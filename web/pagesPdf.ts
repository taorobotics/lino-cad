import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

class PageError extends Error {}

/** Render just the requested page locally. Keep scale and bounds in sync
 * with backend/trace_input.py so selection and calibration use the same grid. */
export async function rasterizePdf(
  file: File,
  page: number,
): Promise<{ bytes: Uint8Array; pages: number }> {
  if (!file.size || file.size > 24 * 1024 * 1024 || !Number.isInteger(page) || page < 1) {
    throw new PageError('请上传不超过 24 MiB 的图片或 PDF，页码从 1 开始。')
  }

  const canvas = document.createElement('canvas')
  let task: ReturnType<typeof getDocument> | undefined
  try {
    task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    const pdf = await task.promise
    const pages = pdf.numPages
    if (page > pages) throw new PageError('页码超出范围。')
    const sheet = await pdf.getPage(page)
    const { width, height } = sheet.getViewport({ scale: 1 })
    const longest = Math.max(width, height)
    const shortest = Math.min(width, height)
    if (!(shortest >= 1 && longest <= 30000 && shortest * 15 >= longest)) {
      throw new PageError('页面尺寸异常，请改用截图。')
    }

    const viewport = sheet.getViewport({ scale: Math.min(8, 5030 / longest) })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await sheet.render({ canvas, viewport, background: '#fff' }).promise
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!png) throw new PageError('无法生成页面图像，请改用单页截图。')
    return { bytes: new Uint8Array(await png.arrayBuffer()), pages }
  } catch (error) {
    if (error instanceof PageError) throw error
    throw new Error('无法解析 PDF，请先解密或改用单页截图。')
  } finally {
    canvas.width = canvas.height = 0
    await task?.destroy()
  }
}
