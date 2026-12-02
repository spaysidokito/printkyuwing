import asyncio
import base64
import hashlib
import hmac
import io
import json
import os
import subprocess
import tempfile
import time
import zipfile
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

MAX_CONCURRENT_CONVERSIONS = 2
CONVERSION_TIMEOUT_SECONDS = 60
MAX_REQUEST_BODY_BYTES = int(os.environ.get("MAX_REQUEST_BODY_BYTES", str(30 * 1024 * 1024)))
WORD_MIME_EXTENSIONS = {
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
}
DOC_MAGIC = bytes.fromhex("D0CF11E0A1B11AE1")
conversion_slots = asyncio.Semaphore(MAX_CONCURRENT_CONVERSIONS)
ticket_lock = asyncio.Lock()
used_tickets: dict[str, int] = {}

app = FastAPI(docs_url=None, redoc_url=None)
allowed_origins = [
    origin.strip()
    for origin in os.environ.get(
        "ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173"
    ).split(",")
    if origin.strip()
]
class RequestBodyLimitMiddleware:
    def __init__(self, application: Any) -> None:
        self.application = application

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope["type"] != "http" or scope["path"] != "/convert" or scope["method"] != "POST":
            await self.application(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length:
            try:
                if int(content_length) > MAX_REQUEST_BODY_BYTES:
                    await self._send_json_error(
                        send, 413, "The upload exceeds the conversion service request limit."
                    )
                    return
            except ValueError:
                await self._send_json_error(send, 400, "Invalid request content length.")
                return

        authorization = headers.get(b"authorization", b"").decode("latin-1")
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token:
            await self._send_json_error(send, 401, "A conversion ticket is required.")
            return

        try:
            claims = verify_ticket(token)
            await consume_ticket(claims)
        except HTTPException as error:
            await self._send_json_error(send, error.status_code, str(error.detail))
            return

        scope.setdefault("state", {})["conversion_claims"] = claims
        request_limit = min(MAX_REQUEST_BODY_BYTES, claims["maxBytes"] + 1024 * 1024)
        received_bytes = 0
        response_started = False

        async def limited_receive() -> dict[str, Any]:
            nonlocal received_bytes
            message = await receive()
            if message["type"] == "http.request":
                received_bytes += len(message.get("body", b""))
                if received_bytes > request_limit:
                    raise RequestBodyTooLarge
            return message

        async def tracked_send(message: dict[str, Any]) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.application(scope, limited_receive, tracked_send)
        except RequestBodyTooLarge:
            if not response_started:
                await self._send_json_error(
                    send, 413, "The upload exceeds the conversion service request limit."
                )

    @staticmethod
    async def _send_json_error(send: Any, status_code: int, detail: str) -> None:
        body = json.dumps({"detail": detail}).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": status_code,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode("ascii")),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})


class RequestBodyTooLarge(Exception):
    pass


app.add_middleware(RequestBodyLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


def decode_base64url(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def verify_ticket(token: str) -> dict[str, Any]:
    secret = os.environ.get("DOC_CONVERTER_SHARED_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(status_code=503, detail="Document conversion is not configured.")
    if len(token) > 4096:
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")

    encoded_payload, separator, encoded_signature = token.partition(".")
    if not separator:
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")

    try:
        payload_bytes = encoded_payload.encode("ascii")
        provided_signature = decode_base64url(encoded_signature)
        claims = json.loads(decode_base64url(encoded_payload))
        expected_signature = hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha256).digest()
    except (ValueError, UnicodeError):
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.") from None

    if not hmac.compare_digest(expected_signature, provided_signature):
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")
    if not isinstance(claims, dict):
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")
    expires_at = claims.get("exp")
    if type(expires_at) not in (int, float) or expires_at <= time.time():
        raise HTTPException(status_code=401, detail="Conversion ticket has expired.")
    if claims.get("mimeType") not in WORD_MIME_EXTENSIONS:
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")
    if type(claims.get("maxBytes")) is not int or claims["maxBytes"] <= 0:
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")
    if not isinstance(claims.get("nonce"), str) or not claims["nonce"]:
        raise HTTPException(status_code=401, detail="Invalid conversion ticket.")
    return claims


async def consume_ticket(claims: dict[str, Any]) -> None:
    now = int(time.time())
    nonce = claims["nonce"]
    async with ticket_lock:
        for used_nonce, expires_at in list(used_tickets.items()):
            if expires_at <= now:
                del used_tickets[used_nonce]
        if nonce in used_tickets:
            raise HTTPException(status_code=409, detail="This conversion ticket has already been used.")
        used_tickets[nonce] = int(claims["exp"])


def validate_word_file(content: bytes, mime_type: str) -> None:
    if mime_type == "application/msword":
        if not content.startswith(DOC_MAGIC):
            raise HTTPException(status_code=415, detail="The uploaded file is not a valid DOC document.")
        return

    if not content.startswith(b"PK"):
        raise HTTPException(status_code=415, detail="The uploaded file is not a valid DOCX document.")
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            names = set(archive.namelist())
    except (OSError, zipfile.BadZipFile):
        raise HTTPException(status_code=415, detail="The uploaded file is not a valid DOCX document.") from None
    if "[Content_Types].xml" not in names or "word/document.xml" not in names:
        raise HTTPException(status_code=415, detail="The uploaded file is not a valid DOCX document.")


def convert_to_pdf(content: bytes, extension: str, max_bytes: int) -> bytes:
    with tempfile.TemporaryDirectory(prefix="word-convert-") as temp_dir:
        work_dir = Path(temp_dir)
        input_path = work_dir / f"source{extension}"
        output_path = work_dir / "source.pdf"
        profile_path = work_dir / "libreoffice-profile"
        input_path.write_bytes(content)
        command = [
            "soffice",
            f"-env:UserInstallation={profile_path.as_uri()}",
            "--headless",
            "--convert-to",
            "pdf:writer_pdf_Export",
            "--outdir",
            str(work_dir),
            str(input_path),
        ]
        try:
            result = subprocess.run(
                command,
                check=False,
                capture_output=True,
                timeout=CONVERSION_TIMEOUT_SECONDS,
                env={**os.environ, "HOME": temp_dir, "SAL_USE_VCLPLUGIN": "svp"},
            )
        except subprocess.TimeoutExpired:
            raise HTTPException(status_code=422, detail="Word-to-PDF conversion timed out.") from None
        if result.returncode != 0 or not output_path.is_file():
            raise HTTPException(status_code=422, detail="This Word document could not be converted.")

        if output_path.stat().st_size > max_bytes:
            raise HTTPException(
                status_code=413,
                detail="The converted PDF exceeds the print shop's file size limit.",
            )
        pdf = output_path.read_bytes()
        if not pdf.startswith(b"%PDF-"):
            raise HTTPException(status_code=422, detail="The conversion service returned an invalid PDF.")
        return pdf


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/convert")
async def convert(request: Request, file: UploadFile = File(...)) -> Response:
    claims = request.state.conversion_claims
    mime_type = claims["mimeType"]
    extension = WORD_MIME_EXTENSIONS[mime_type]
    if Path(file.filename or "").suffix.lower() != extension:
        raise HTTPException(status_code=415, detail="The file extension does not match its format.")

    content = await file.read(claims["maxBytes"] + 1)
    if not content or len(content) > claims["maxBytes"]:
        raise HTTPException(status_code=413, detail="The Word document is empty or too large.")
    validate_word_file(content, mime_type)

    async with conversion_slots:
        pdf = await asyncio.to_thread(convert_to_pdf, content, extension, claims["maxBytes"])
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Cache-Control": "no-store",
            "Content-Disposition": 'attachment; filename="converted.pdf"',
        },
    )
