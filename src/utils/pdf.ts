/**
 * 轻量 PDF 生成器：把每页的 JPEG 图片嵌入 PDF（DCTDecode），无需第三方依赖。
 *
 * 每个 PDF 页面对应一张渲染好的整页图片（含页边距、页眉页脚），
 * 这样长网页可以按 A4/A3 分页，避免内容被分页线切断。
 */

export interface PdfImagePage {
  /** JPEG 二进制数据 */
  jpeg: Uint8Array
  /** 页面宽度（pt） */
  widthPt: number
  /** 页面高度（pt） */
  heightPt: number
  /** 图片像素宽度 */
  pixelWidth: number
  /** 图片像素高度 */
  pixelHeight: number
}

const encoder = new TextEncoder()

function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100)
}

export function buildPdf(pages: PdfImagePage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error('没有可导出的页面')
  }

  const chunks: Uint8Array[] = []
  let size = 0

  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    size += bytes.length
  }

  const objectCount = 2 + pages.length * 3
  const offsets = new Array<number>(objectCount + 1).fill(0)

  const startObject = (id: number) => {
    offsets[id] = size
    push(`${id} 0 obj\n`)
  }

  const pageIdOf = (index: number) => 3 + index * 3

  push('%PDF-1.4\n')
  // 二进制标记，提示阅读器这是二进制文件
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  startObject(1)
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')

  startObject(2)
  const kids = pages.map((_, index) => `${pageIdOf(index)} 0 R`).join(' ')
  push(
    `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>\nendobj\n`,
  )

  pages.forEach((page, index) => {
    const pageId = pageIdOf(index)
    const contentId = pageId + 1
    const imageId = pageId + 2
    const width = formatNumber(page.widthPt)
    const height = formatNumber(page.heightPt)

    startObject(pageId)
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
        `/Resources << /XObject << /Im0 ${imageId} 0 R >> /ProcSet [/PDF /ImageC] >> ` +
        `/Contents ${contentId} 0 R >>\nendobj\n`,
    )

    const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ\n`
    startObject(contentId)
    push(`<< /Length ${encoder.encode(content).length} >>\nstream\n`)
    push(content)
    push('endstream\nendobj\n')

    startObject(imageId)
    push(
      `<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} ` +
        `/Height ${page.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
    )
    push(page.jpeg)
    push('\nendstream\nendobj\n')
  })

  const xrefOffset = size
  push(`xref\n0 ${objectCount + 1}\n`)
  push('0000000000 65535 f \n')
  for (let id = 1; id <= objectCount; id++) {
    push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`)
  }
  push(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF\n`,
  )

  const output = new Uint8Array(size)
  let cursor = 0
  for (const chunk of chunks) {
    output.set(chunk, cursor)
    cursor += chunk.length
  }
  return output
}
