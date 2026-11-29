/** 녹화한 파일의 바이트를 읽는다 (업로드 본문 = 파일 그대로). */
export async function readFile(path: string): Promise<Blob> {
  const uri = path.startsWith('file://') ? path : `file://${path}`;
  const res = await fetch(uri);
  return res.blob();
}
