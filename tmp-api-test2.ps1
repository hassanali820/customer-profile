$dest = Join-Path $env:TEMP "portal-test"
$base = "http://localhost:8090"
$cookies = Join-Path $dest "cookies.txt"
$slug = "abc-technologies-49a55a"
$id = 3

function Show-Step($name) { Write-Output ""; Write-Output "==== $name ====" }

Show-Step "PUBLIC NO AUTH"
curl.exe -s -o "$dest\public.json" -w "status=%{http_code}" "$base/api/public/profiles/$slug"
Write-Output ""
Get-Content "$dest\public.json"

Show-Step "ADMIN LIST WITHOUT COOKIE"
curl.exe -s -o "$dest\noauth.txt" -w "status=%{http_code}" "$base/api/clients"
Write-Output ""
Get-Content "$dest\noauth.txt"

Show-Step "VIDEO RANGE"
curl.exe -s -D "$dest\range.txt" -o "$dest\range.bin" -H "Range: bytes=0-200" "$base/api/public/profiles/$slug/video"
Get-Content "$dest\range.txt"

Show-Step "PDF DOWNLOAD"
curl.exe -s -D "$dest\pdf-headers.txt" -o "$dest\downloaded.pdf" "$base/api/public/profiles/$slug/documents/2/download"
Get-Content "$dest\pdf-headers.txt"
Write-Output ("pdf-bytes=" + (Get-Item "$dest\downloaded.pdf").Length)

Show-Step "DOCX DOWNLOAD"
curl.exe -s -D "$dest\docx-headers.txt" -o "$dest\downloaded.docx" "$base/api/public/profiles/$slug/documents/3/download"
Get-Content "$dest\docx-headers.txt"

Show-Step "LOGO"
curl.exe -s -o "$dest\logo-out.png" -w "status=%{http_code} type=%{content_type} size=%{size_download}" "$base/api/public/profiles/$slug/logo"
Write-Output ""

Show-Step "POSTER"
curl.exe -s -o "$dest\poster.jpg" -w "status=%{http_code} type=%{content_type} size=%{size_download}" "$base/api/public/profiles/$slug/poster"
Write-Output ""

Show-Step "FAKE PDF"
curl.exe -s -b $cookies -o "$dest\fake.json" -w "status=%{http_code}" -F "documents=@$dest\notes.pdf;type=application/pdf" "$base/api/clients/$id/documents"
Write-Output ""
Get-Content "$dest\fake.json"

Show-Step "LONG VIDEO"
curl.exe -s -b $cookies -o "$dest\long.json" -w "status=%{http_code}" -F "name=Too Long" -F "video=@$dest\long.mp4;type=video/mp4" "$base/api/clients"
Write-Output ""
Get-Content "$dest\long.json"

Show-Step "SEARCH"
curl.exe -s -b $cookies "$base/api/clients?search=ABC&page=1&limit=8"

Show-Step "STATS"
curl.exe -s -b $cookies "$base/api/clients/stats"
