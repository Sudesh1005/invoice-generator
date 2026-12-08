// PDF libraries are big, so they load only when someone downloads a PDF.

async function waitForImages(el) {
  const imgs = [...el.querySelectorAll('img')]
  await Promise.all(
    imgs.map((img) =>
      img.complete && img.naturalWidth
        ? Promise.resolve()
        : new Promise((res) => {
            img.onload = img.onerror = res
          }),
    ),
  )
}

/** Render an A4-width element (794px) into a jsPDF document, adding pages if it is taller than A4. */
export async function elementToPdf(el) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ])
  await waitForImages(el)
  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
  })
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const pageW = 210
  const pageH = 297
  const imgH = (canvas.height * pageW) / canvas.width
  const img = canvas.toDataURL('image/jpeg', 0.92)

  pdf.addImage(img, 'JPEG', 0, 0, pageW, imgH)
  let remaining = imgH - pageH
  let offset = 0
  while (remaining > 1) {
    offset -= pageH
    pdf.addPage()
    pdf.addImage(img, 'JPEG', 0, offset, pageW, imgH)
    remaining -= pageH
  }
  return pdf
}
