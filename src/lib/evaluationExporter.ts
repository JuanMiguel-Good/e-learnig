import jsPDF from 'jspdf'
import * as ExcelJS from 'exceljs'

export interface ExportableOption {
  option_text: string
  order_index: number
}

export interface ExportableQuestion {
  question_text: string
  order_index: number
  options: ExportableOption[]
}

export interface ExportableEvaluation {
  title: string
  courseTitle: string
  questions: ExportableQuestion[]
}

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const PAGE_MARGIN_MM = 15
const PT_TO_MM = 0.3528
const LINE_SPACING = 1.5

function sanitizeFileName(baseName: string): string {
  return baseName.replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

function sortedQuestions(evaluation: ExportableEvaluation): ExportableQuestion[] {
  return [...evaluation.questions]
    .sort((a, b) => a.order_index - b.order_index)
    .map(question => ({
      ...question,
      options: [...question.options].sort((a, b) => a.order_index - b.order_index)
    }))
}

export function exportEvaluationsToPdf(evaluations: ExportableEvaluation[], baseName: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - PAGE_MARGIN_MM * 2
  const bottomLimit = pageHeight - PAGE_MARGIN_MM
  let y = PAGE_MARGIN_MM

  const lineHeightFor = (fontSize: number) => fontSize * PT_TO_MM * LINE_SPACING

  const ensureSpace = (height: number) => {
    if (y + height > bottomLimit) {
      doc.addPage()
      y = PAGE_MARGIN_MM
    }
  }

  const writeBlock = (
    text: string,
    x: number,
    width: number,
    fontSize: number,
    style: 'normal' | 'bold',
    color: [number, number, number]
  ) => {
    doc.setFont('helvetica', style)
    doc.setFontSize(fontSize)
    doc.setTextColor(color[0], color[1], color[2])
    const lines = doc.splitTextToSize(text, width) as string[]
    const lineHeight = lineHeightFor(fontSize)
    for (const line of lines) {
      ensureSpace(lineHeight)
      doc.text(line, x, y)
      y += lineHeight
    }
  }

  evaluations.forEach((evaluation, index) => {
    if (index > 0) {
      doc.addPage()
      y = PAGE_MARGIN_MM
    }

    writeBlock(evaluation.title, PAGE_MARGIN_MM, contentWidth, 16, 'bold', [30, 41, 59])
    writeBlock(`Curso: ${evaluation.courseTitle}`, PAGE_MARGIN_MM, contentWidth, 11, 'normal', [100, 116, 139])
    y += 4

    const questions = sortedQuestions(evaluation)

    if (questions.length === 0) {
      writeBlock('Esta evaluación no tiene preguntas registradas.', PAGE_MARGIN_MM, contentWidth, 11, 'normal', [71, 85, 105])
      return
    }

    questions.forEach((question, questionIndex) => {
      y += 3
      writeBlock(
        `${questionIndex + 1}. ${question.question_text}`,
        PAGE_MARGIN_MM,
        contentWidth,
        11,
        'bold',
        [30, 41, 59]
      )

      question.options.forEach((option, optionIndex) => {
        writeBlock(
          `${OPTION_LETTERS[optionIndex] ?? optionIndex + 1}) ${option.option_text}`,
          PAGE_MARGIN_MM + 6,
          contentWidth - 6,
          10,
          'normal',
          [51, 65, 85]
        )
      })
    })
  })

  const totalPages = doc.getNumberOfPages()
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(`Página ${page} de ${totalPages}`, pageWidth / 2, pageHeight - 8, { align: 'center' })
  }

  doc.save(`${sanitizeFileName(baseName)}.pdf`)
}

export async function exportEvaluationsToExcel(evaluations: ExportableEvaluation[], baseName: string) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Preguntas')

  sheet.columns = [
    { header: 'Evaluación', key: 'evaluation', width: 36 },
    { header: 'Curso', key: 'course', width: 36 },
    { header: 'N° pregunta', key: 'number', width: 13 },
    { header: 'Pregunta', key: 'question', width: 60 },
    { header: 'Letra', key: 'letter', width: 8 },
    { header: 'Alternativa', key: 'option', width: 50 }
  ]

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }
  headerRow.alignment = { vertical: 'middle' }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]

  evaluations.forEach(evaluation => {
    const questions = sortedQuestions(evaluation)

    if (questions.length === 0) {
      sheet.addRow({
        evaluation: evaluation.title,
        course: evaluation.courseTitle,
        question: 'Sin preguntas registradas'
      })
      return
    }

    questions.forEach((question, questionIndex) => {
      if (question.options.length === 0) {
        sheet.addRow({
          evaluation: evaluation.title,
          course: evaluation.courseTitle,
          number: questionIndex + 1,
          question: question.question_text
        })
        return
      }

      question.options.forEach((option, optionIndex) => {
        sheet.addRow({
          evaluation: evaluation.title,
          course: evaluation.courseTitle,
          number: questionIndex + 1,
          question: question.question_text,
          letter: OPTION_LETTERS[optionIndex] ?? String(optionIndex + 1),
          option: option.option_text
        })
      })
    })
  })

  sheet.eachRow((row, rowNumber) => {
    row.eachCell({ includeEmpty: true }, cell => {
      cell.alignment = { vertical: 'top', wrapText: true }
      if (rowNumber > 1) {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        }
      }
    })
  })

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  downloadBlob(blob, `${sanitizeFileName(baseName)}.xlsx`)
}
