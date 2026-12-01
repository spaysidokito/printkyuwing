# Word document converter

This small self-hosted service converts `.doc` and `.docx` files to temporary PDFs using LibreOffice. It does not store uploads; its temporary working directory is removed after each conversion.

## Deploy on Railway

1. Create a Railway service from this repository and set its root directory to `services/word-converter`. Railway will build the included Dockerfile.
2. Set `DOC_CONVERTER_SHARED_SECRET` on the service to a randomly generated secret of at least 32 characters.
3. Set `ALLOWED_ORIGINS` to the exact public PrintQueue origin, for example `https://your-printqueue-domain.example`. Add localhost origins only for local development.
4. If the PrintQueue per-file limit is above 25 MiB, set `MAX_REQUEST_BODY_BYTES` slightly above that limit to allow multipart overhead. Its default is 30 MiB.
5. Configure the service health-check path as `/health`, keep it to one replica (tickets are replay-protected in memory), deploy, and copy its HTTPS public URL.
6. In Lovable Secrets, set `DOC_CONVERTER_URL` to that service URL and set `DOC_CONVERTER_SHARED_SECRET` to the same secret used by Railway.

The app signs short-lived conversion tickets on the server. The shared secret is never sent to the browser. The converter requires a valid ticket, restricts input formats and size, limits concurrent conversions, and deletes temporary files when each request completes.
