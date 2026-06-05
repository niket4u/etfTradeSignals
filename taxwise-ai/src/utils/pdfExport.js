import jsPDF from 'jspdf'

export function exportChatToPDF(messages, filename = 'taxwise-ai-session.pdf') {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const margin = 40
  const pageWidth = doc.internal.pageSize.getWidth()
  const maxLineWidth = pageWidth - margin * 2
  let y = margin

  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.text('TaxWise AI — Session Summary', margin, y)
  y += 28

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(100)
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y)
  y += 24

  doc.setDrawColor(200)
  doc.line(margin, y, pageWidth - margin, y)
  y += 20

  for (const msg of messages) {
    if (y > 700) {
      doc.addPage()
      y = margin
    }

    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(msg.role === 'user' ? '#1d4ed8' : '#059669')
    doc.text(msg.role === 'user' ? 'You' : 'TaxWise AI', margin, y)
    y += 14

    doc.setFont('helvetica', 'normal')
    doc.setTextColor('#111827')
    doc.setFontSize(10)

    const lines = doc.splitTextToSize(msg.content, maxLineWidth)
    for (const line of lines) {
      if (y > 720) {
        doc.addPage()
        y = margin
      }
      doc.text(line, margin, y)
      y += 14
    }
    y += 10
  }

  doc.save(filename)
}

export function exportSummaryToPDF(data, filename = 'taxwise-ai-summary.pdf') {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const margin = 40
  let y = margin

  doc.setFontSize(20)
  doc.setFont('helvetica', 'bold')
  doc.text('TaxWise AI — Tax Summary', margin, y)
  y += 30

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(100)
  doc.text(`Tax Year: ${data.taxYear ?? new Date().getFullYear()}`, margin, y)
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin + 150, y)
  y += 24

  for (const [section, fields] of Object.entries(data.sections ?? {})) {
    if (y > 680) { doc.addPage(); y = margin }

    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor('#111827')
    doc.text(section, margin, y)
    y += 18

    for (const [label, value] of Object.entries(fields)) {
      if (y > 710) { doc.addPage(); y = margin }
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.text(`${label}:`, margin + 10, y)
      doc.text(String(value), margin + 180, y)
      y += 15
    }
    y += 12
  }

  doc.save(filename)
}
