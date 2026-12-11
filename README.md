# Client Portal

A small web application for sharing a client profile, a short introduction video, and documents through one public link.

Administrators sign in, create a client, and upload a logo, a video of up to 60 seconds, and documents. Each client gets a public address such as `/profile/abc-technologies-a82f31`. Anyone with that link can watch the video and download the documents. Visitors do not need an account.

## Technology

- Frontend: React, Vite, Tailwind CSS, React Router, Axios
- Backend: Node.js, Express, JWT, Multer
- Database: PostgreSQL
- Files: local Docker volumes (logos, videos, and documents are not stored in the database)
- Containers: frontend (Nginx), backend, PostgreSQL

The backend image includes FFmpeg so it can read the real video duration and create a poster frame. That is part of the backend container, not a separate service.

Uploaded files are saved under keys such as `videos/<random-name>.mp4`. The database stores the key and the original document name. The storage functions in `backend/src/services/storage.js` are the only place that reads and writes those files, so they can later be swapped for S3 without changing the rest of the API.

## Project structure

```
frontend/     React application and Nginx reverse proxy
backend/      Express API, SQL schema, and file handling
docker-compose.yml
.env.example
```

## Requirements

Docker Engine and Docker Compose. Node.js and PostgreSQL do not need to be installed on the host.

## Setup

```bash
cp .env.example .env
```

Edit `.env` before the first start. Change `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. `JWT_SECRET` must be at least 24 characters.

| Variable | Purpose |
| --- | --- |
| `APP_PORT` | Host port for the website. Default `8080`. Use `80` on a server if you want the site on the normal HTTP port. |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database credentials. PostgreSQL is not published to the host. |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Signs the administrator session. Default lifetime is 12 hours. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First administrator, created only when that email does not already exist. |
| `MAX_VIDEO_MB`, `MAX_DOCUMENT_MB`, `MAX_LOGO_MB` | Upload size limits. |
| `MAX_VIDEO_SECONDS` | Maximum introduction video length. Default `60`. |
| `COOKIE_SECURE` | Set to `true` only when the site is served over HTTPS. |
| `CORS_ORIGIN` | Leave empty for the normal Docker setup. Set it only if a browser on another origin calls the API directly. |

## Run

From the project directory:

```bash
docker compose up -d --build
```

Open `http://localhost:8080` (or the host and port you set). Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Check that the containers are running:

```bash
docker compose ps
```

The backend waits until PostgreSQL is ready, creates the tables, and creates the first administrator.

## Stop and restart

```bash
docker compose down
docker compose up -d
```

`docker compose down` stops the containers and keeps the database and uploaded files. Do not add `-v` unless you intend to delete that data.

Restart without rebuilding:

```bash
docker compose restart
```

Follow logs:

```bash
docker compose logs -f
```

## Administrator account

There is no public registration. The first account comes from `.env` on startup.

Changing `ADMIN_PASSWORD` later does not change an existing account. Use **Settings** in the dashboard to change the name or password.

To recreate the administrator from the current `.env` values, delete the admin rows and restart the backend:

```bash
docker compose exec -T postgres psql -U portal -d client_portal -c "DELETE FROM admins;"
docker compose restart backend
```

Use the `POSTGRES_USER` and `POSTGRES_DB` values from your `.env` if they differ from the example.

## Create a client profile

1. Sign in.
2. Open **Add New Client**.
3. Enter the client or company name.
4. Optionally add a short description and a PNG, JPG, or WebP logo.
5. Upload an MP4 or WebM introduction video. It must be 60 seconds or shorter. The browser checks the length first, and the server checks the file again with FFmpeg.
6. Optionally add PDF, Word, Excel, or PowerPoint files.
7. Save the profile.

The server stores a unique public slug. Renaming the client, replacing the video, or changing documents does not change that link.

## Share a profile

On **All Clients** or the edit page you can:

- **View** opens the public page in a new tab.
- **Copy** copies the full public URL.
- **Share** uses the browser share dialog where it exists, and copies the link otherwise.
- **Active / Inactive** controls whether visitors can open the profile. A deactivated profile shows an unavailable message. The link itself stays the same.

Visitors do not sign in. They can play the video in the browser and download documents under their original file names.

## Backups

Database:

```bash
docker compose exec -T postgres pg_dump -U portal -d client_portal > backup.sql
```

Restore into a running database:

```bash
docker compose exec -T postgres psql -U portal -d client_portal < backup.sql
```

Uploaded files live in three Docker volumes: `client-portal_videos_data`, `client-portal_documents_data`, and `client-portal_logos_data`.

```bash
docker run --rm \
  -v client-portal_videos_data:/data/videos \
  -v client-portal_documents_data:/data/documents \
  -v client-portal_logos_data:/data/logos \
  -v "$PWD":/backup \
  alpine tar czf /backup/uploads-backup.tar.gz -C /data .
```

Restore the archive into the same volumes only while the backend container is stopped, so files are not changing during the copy.

Database data is in the volume `client-portal_postgres_data`.

## Deployment

On an Ubuntu server, install Docker, copy this project and a private `.env`, then run `docker compose up -d --build`.

Point a domain at the server and publish port 80, or put TLS in front of `APP_PORT`. Set `COOKIE_SECURE=true` when the browser uses HTTPS. The PostgreSQL port stays closed.

## API overview

Administrator routes require the session cookie or `Authorization: Bearer <token>`.

- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/clients`
- `POST /api/clients`
- `GET /api/clients/:id`
- `PUT /api/clients/:id`
- `DELETE /api/clients/:id`
- `PATCH /api/clients/:id/status`
- `POST /api/clients/:id/documents`
- `DELETE /api/documents/:id`
- `GET /api/public/profiles/:slug`
- `GET /api/public/profiles/:slug/video`
- `GET /api/public/profiles/:slug/documents/:documentId/download`

Public routes return profile fields, not storage paths or administrator data.
