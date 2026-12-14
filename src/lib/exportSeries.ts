import type { SeriesPoint } from './dashboardSeries'

const CSV_HEADER = ['Ngày', 'Tạo mới', 'Hoàn thành', 'Doanh thu (VND)']

// Built from the code point instead of pasted as a character: an invisible literal is the first thing an
// editor or a copy-paste strips out.
const BOM = String.fromCharCode(0xfeff)
const LINE_BREAK = '\r\n'

/**
 * Excel opened as vi-VN expects a semicolon and a BOM: with a comma every row lands in one column, and
 * without the BOM the Vietnamese header arrives as mojibake. Amounts stay unseparated so the column is
 * still numeric.
 */
export const seriesToCsv = (points: SeriesPoint[]): string =>
  BOM + [CSV_HEADER.join(';'), ...points.map(csvRow)].join(LINE_BREAK) + LINE_BREAK

const csvRow = (point: SeriesPoint): string =>
  [csvCell(point.fullLabel), point.created, point.settled, point.revenue].join(';')

// A bucket label is plain text today, but a field containing ; or a line break must not split the row.
const csvCell = (value: string): string =>
  /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value

export const downloadText = (filename: string, text: string, mime = 'text/csv;charset=utf-8'): void => {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/**
 * The chart's own <svg> carries width and height only through CSS, so a serialised copy would rasterise
 * to nothing. The clone takes the measured box as attributes before it becomes a data URL.
 */
export const svgToPngBlob = async (svg: SVGSVGElement, scale = 2): Promise<Blob | null> => {
  const box = svg.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return null
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('width', String(Math.round(box.width)))
  clone.setAttribute('height', String(Math.round(box.height)))
  clone.removeAttribute('style')
  const markup = new XMLSerializer().serializeToString(clone)
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`

  const image = new Image()
  const loaded = await new Promise<boolean>((resolve) => {
    image.onload = () => resolve(true)
    image.onerror = () => resolve(false)
    image.src = url
  })
  if (!loaded) return null

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.width * scale)
  canvas.height = Math.round(box.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.scale(scale, scale)
  ctx.drawImage(image, 0, 0)
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'))
}

export const downloadBlob = (filename: string, blob: Blob): void => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/**
 * PNG when the browser can rasterise the chart, vector SVG when it cannot (a tainted or unsupported
 * source returns nothing). Either way the button produces a file instead of failing silently, and the
 * extension says which one arrived. Null only when there is no painted chart to read.
 */
export const exportChartImage = async (
  svg: SVGSVGElement,
  baseName: string,
  scale = 2,
): Promise<'png' | 'svg' | null> => {
  const png = await svgToPngBlob(svg, scale)
  if (png) {
    downloadBlob(`${baseName}.png`, png)
    return 'png'
  }
  if (svg.getBoundingClientRect().width === 0) return null
  downloadText(
    `${baseName}.svg`,
    new XMLSerializer().serializeToString(svg),
    'image/svg+xml;charset=utf-8',
  )
  return 'svg'
}
