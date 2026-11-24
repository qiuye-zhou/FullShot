export type PageSizeKey = 'a4' | 'a3' | 'letter' | 'legal'
export type Orientation = 'portrait' | 'landscape'

export interface Settings {
  size: PageSizeKey
  orientation: Orientation
  /** 页边距（mm） */
  margin: number
  /** 输出分辨率（DPI） */
  dpi: number
  /** JPEG 质量 0.6 ~ 0.98 */
  quality: number
  /** 页眉：标题 + 日期 */
  header: boolean
  /** 页脚：来源网址 + 页码 */
  footer: boolean
}

export interface PageItem {
  id: string
  /** 该页内容在整页中的起始位置（CSS px） */
  start: number
  end: number
  rotate: 0 | 90 | 180 | 270
  removed: boolean
}

export const PAGE_SIZES: Record<
  PageSizeKey,
  { label: string; width: number; height: number }
> = {
  a4: { label: 'A4 (210 × 297mm)', width: 210, height: 297 },
  a3: { label: 'A3 (297 × 420mm)', width: 297, height: 420 },
  letter: { label: 'Letter (216 × 279mm)', width: 215.9, height: 279.4 },
  legal: { label: 'Legal (216 × 356mm)', width: 215.9, height: 355.6 },
}

export const DEFAULT_SETTINGS: Settings = {
  size: 'a4',
  orientation: 'portrait',
  margin: 10,
  dpi: 150,
  quality: 0.92,
  header: true,
  footer: true,
}

export const MM_PER_INCH = 25.4

export const mmToPx = (mm: number, dpi: number) => (mm / MM_PER_INCH) * dpi
