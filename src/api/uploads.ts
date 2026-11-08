import { http } from './client'

export interface UploadResult {
  url: string
  key: string
  contentType: string
  size: number
}

/**
 * Sends one image to `POST /uploads` and returns the path to store in an `avatarUrl` field.
 *
 * The browser hands over a `File`, so no URI trick is needed here — that is the mobile client's
 * problem. The value written into the form stays editable, because the console keeps the
 * draft-and-explicit-Save rule.
 */
export async function uploadImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await http.post<UploadResult>('/uploads', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
  })
  return data.url
}
