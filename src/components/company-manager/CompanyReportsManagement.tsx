import React, { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  ClipboardCheck,
  User,
  Search,
  Download,
  Award,
  BookOpen,
  CheckCircle,
  XCircle,
  Clock,
  Filter,
  HelpCircle,
  FileText,
  X
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { exportReportsToExcel } from '../../lib/reportsExporter'
import { CertificateBulkGenerator } from '../../lib/certificateBulkGenerator'

interface ParticipantCourseProgress {
  participant_id: string
  first_name: string
  last_name: string
  email: string
  dni: string | null
  area: string | null
  company_name: string
  company_id: string
  course_id: string
  course_title: string
  course_image: string | null
  activity_type: 'full_course' | 'topic' | 'attendance_only'
  assigned_date: string
  started_date: string | null
  completed_date: string | null
  progress: number
  total_modules: number
  completed_modules: number
  total_lessons: number
  completed_lessons: number
  requires_evaluation: boolean
  evaluation_status: 'not_started' | 'passed' | 'failed' | 'pending'
  evaluation_score: number | null
  evaluation_attempts: number
  max_attempts: number
  signature_status: 'signed' | 'pending' | 'not_required'
  certificate_status: 'generated' | 'ready_to_generate' | 'pending'
  certificate_url: string | null
  certificate_date: string | null
  last_activity: string | null
}

export default function CompanyReportsManagement() {
  const { user } = useAuth()
  const [participantCourses, setParticipantCourses] = useState<ParticipantCourseProgress[]>([])
  const [filteredParticipantCourses, setFilteredParticipantCourses] = useState<ParticipantCourseProgress[]>([])
  const [companyName, setCompanyName] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'not_started'>('all')
  const [courseFilter, setCourseFilter] = useState<string>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingData, setIsLoadingData] = useState(false)
  const [hasLoadedData, setHasLoadedData] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [courses, setCourses] = useState<any[]>([])
  const [generatingCertificate, setGeneratingCertificate] = useState<string | null>(null)

  const isEligibleForCertificate = (item: ParticipantCourseProgress): boolean => {
    if (item.certificate_status === 'generated') return false
    if (item.activity_type === 'attendance_only') {
      return item.signature_status === 'signed'
    }
    if (item.activity_type === 'topic') {
      return item.requires_evaluation ? item.evaluation_status === 'passed' : true
    }
    // full_course
    const lessonsDone = item.total_lessons === 0 || item.progress === 100
    const evalDone = !item.requires_evaluation || item.evaluation_status === 'passed'
    return lessonsDone && evalDone
  }

  const handleGenerateSingleCertificate = async (participantId: string, courseId: string) => {
    const key = `${participantId}-${courseId}`
    setGeneratingCertificate(key)
    try {
      const url = await CertificateBulkGenerator.generateSingleCertificate(participantId, courseId)
      setParticipantCourses(prev =>
        prev.map(item =>
          item.participant_id === participantId && item.course_id === courseId
            ? { ...item, certificate_status: 'generated', certificate_url: url }
            : item
        )
      )
      toast.success('Certificado generado exitosamente')
    } catch (error) {
      console.error('Error generating certificate:', error)
      toast.error('Error al generar el certificado')
    } finally {
      setGeneratingCertificate(null)
    }
  }

  useEffect(() => {
    if (user?.company_id) {
      loadInitialData()
    }
  }, [user?.company_id])

  useEffect(() => {
    applyFilters()
  }, [participantCourses, searchTerm, statusFilter, courseFilter])

  const loadInitialData = async () => {
    if (!user?.company_id) {
      toast.error('No tienes una empresa asignada')
      setIsLoading(false)
      return
    }

    try {
      setIsLoading(true)

      const { data: companyData } = await supabase
        .from('companies')
        .select('razon_social')
        .eq('id', user.company_id)
        .single()

      setCompanyName(companyData?.razon_social || '')

      const { data: participants } = await supabase
        .from('users')
        .select('id')
        .in('role', ['participant', 'company_manager'])
        .eq('company_id', user.company_id)

      if (!participants || participants.length === 0) {
        setIsLoading(false)
        return
      }

      const participantIds = participants.map(p => p.id)

      const { data: allAssignments } = await supabase
        .from('course_assignments')
        .select('course_id, courses!inner(id, title, requires_evaluation, activity_type)')
        .in('user_id', participantIds)

      const uniqueCoursesMap = new Map<string, any>()
      allAssignments?.forEach((assignment: any) => {
        const course = assignment.courses
        if (!uniqueCoursesMap.has(course.id)) {
          uniqueCoursesMap.set(course.id, {
            id: course.id,
            title: course.title,
            requires_evaluation: course.requires_evaluation,
            activity_type: course.activity_type
          })
        }
      })

      const coursesWithAssignments = Array.from(uniqueCoursesMap.values()).sort((a, b) =>
        a.title.localeCompare(b.title)
      )
      setCourses(coursesWithAssignments)
    } catch (error) {
      console.error('Error loading initial data:', error)
      toast.error('Error al cargar datos iniciales')
    } finally {
      setIsLoading(false)
    }
  }

  const loadReportData = async () => {
    if (courseFilter === 'all') {
      toast.error('Por favor selecciona un curso')
      return
    }

    if (!user?.company_id) {
      toast.error('No tienes una empresa asignada')
      return
    }

    try {
      setIsLoadingData(true)

      const { data: participants } = await supabase
        .from('users')
        .select('id, first_name, last_name, email, dni, area')
        .in('role', ['participant', 'company_manager'])
        .eq('company_id', user.company_id)

      if (!participants || participants.length === 0) {
        setParticipantCourses([])
        setHasLoadedData(true)
        return
      }

      const participantIds = participants.map(p => p.id)

      const [
        { data: allAssignments },
        { data: allLessons },
        { data: allLessonProgress },
        { data: allEvaluations },
        { data: allAttempts },
        { data: allSignatures },
        { data: allCertificates }
      ] = await Promise.all([
        supabase
          .from('course_assignments')
          .select('user_id, course_id, assigned_at, courses!inner(id, title, requires_evaluation, activity_type)')
          .in('user_id', participantIds)
          .eq('course_id', courseFilter),
        supabase
          .from('lessons')
          .select('id, module_id, modules!inner(course_id)'),
        supabase
          .from('lesson_progress')
          .select('user_id, lesson_id, completed')
          .in('user_id', participantIds)
          .eq('completed', true),
        supabase
          .from('evaluations')
          .select('id, course_id, max_attempts')
          .eq('is_active', true),
        supabase
          .from('evaluation_attempts')
          .select('id, user_id, evaluation_id, passed, score')
          .in('user_id', participantIds)
          .order('completed_at', { ascending: false }),
        supabase
          .from('attendance_signatures')
          .select('user_id, course_id, evaluation_attempt_id')
          .in('user_id', participantIds),
        supabase
          .from('certificates')
          .select('user_id, course_id, certificate_url')
          .in('user_id', participantIds)
      ])

      const lessonsByCourse = new Map<string, any[]>()
      allLessons?.forEach(lesson => {
        const courseId = lesson.modules.course_id
        if (!lessonsByCourse.has(courseId)) {
          lessonsByCourse.set(courseId, [])
        }
        lessonsByCourse.get(courseId)!.push(lesson)
      })

      const progressMap = new Map()
      allLessonProgress?.forEach(p => {
        progressMap.set(`${p.user_id}-${p.lesson_id}`, true)
      })

      const evaluationsByCourse = new Map()
      allEvaluations?.forEach(e => {
        evaluationsByCourse.set(e.course_id, e)
      })

      const attemptsByUserAndEval = new Map()
      allAttempts?.forEach(a => {
        const key = `${a.user_id}-${a.evaluation_id}`
        if (!attemptsByUserAndEval.has(key)) {
          attemptsByUserAndEval.set(key, [])
        }
        attemptsByUserAndEval.get(key)!.push(a)
      })

      const signaturesByUserAndCourse = new Map<string, boolean>()
      const signaturesByUserAndAttempt = new Map<string, boolean>()
      allSignatures?.forEach(signature => {
        if (signature.evaluation_attempt_id) {
          signaturesByUserAndAttempt.set(`${signature.user_id}-${signature.evaluation_attempt_id}`, true)
        } else if (signature.course_id) {
          signaturesByUserAndCourse.set(`${signature.user_id}-${signature.course_id}`, true)
        }
      })

      const certificatesMap = new Map()
      allCertificates?.forEach(c => {
        certificatesMap.set(`${c.user_id}-${c.course_id}`, c)
      })

      const uniqueCoursesMap = new Map<string, any>()
      allAssignments?.forEach((assignment: any) => {
        const course = assignment.courses
        if (!uniqueCoursesMap.has(course.id)) {
          uniqueCoursesMap.set(course.id, {
            id: course.id,
            title: course.title,
            requires_evaluation: course.requires_evaluation,
            activity_type: course.activity_type
          })
        }
      })

      const coursesWithAssignments = Array.from(uniqueCoursesMap.values()).sort((a, b) =>
        a.title.localeCompare(b.title)
      )
      setCourses(coursesWithAssignments)

      const progressData: ParticipantCourseProgress[] = []

      allAssignments?.forEach((assignment: any) => {
        const participant = participants.find(p => p.id === assignment.user_id)
        if (!participant) return

        const course = assignment.courses
        const courseLessons = lessonsByCourse.get(course.id) || []
        const totalLessons = courseLessons.length

        let completedLessons = 0
        courseLessons.forEach((lesson: any) => {
          if (progressMap.has(`${assignment.user_id}-${lesson.id}`)) {
            completedLessons++
          }
        })

        const activityType = course.activity_type || 'full_course'
        let evaluationStatus: 'not_started' | 'passed' | 'failed' | 'pending' = 'not_started'
        let evaluationScore: number | null = null
        let signatureStatus: 'signed' | 'pending' | 'not_required' = 'not_required'
        if (activityType === 'attendance_only') {
          signatureStatus = signaturesByUserAndCourse.has(`${assignment.user_id}-${course.id}`) ? 'signed' : 'pending'
        }
        const evaluation = evaluationsByCourse.get(course.id)
        const attempts = evaluation ? attemptsByUserAndEval.get(`${assignment.user_id}-${evaluation.id}`) || [] : []

        if (course.requires_evaluation) {
          if (evaluation) {
            if (attempts.length > 0) {
              const bestAttempt = attempts.find((a: any) => a.passed)
              if (bestAttempt) {
                evaluationStatus = 'passed'
                evaluationScore = bestAttempt.score
                signatureStatus = signaturesByUserAndAttempt.has(`${assignment.user_id}-${bestAttempt.id}`)
                  ? 'signed'
                  : 'pending'
              } else {
                evaluationStatus = 'failed'
                evaluationScore = attempts[0]?.score || null
              }
            } else {
              evaluationStatus = 'pending'
            }
          }
        }

        let progress = 0

        if (activityType === 'topic') {
          progress = evaluationStatus === 'passed' ? 100 : 0
        } else if (activityType === 'attendance_only') {
          progress = signatureStatus === 'signed' ? 100 : 0
        } else {
          progress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0
          if (course.requires_evaluation && evaluationStatus === 'passed') progress = 100
        }

        const certificate = certificatesMap.get(`${assignment.user_id}-${course.id}`)
        const certificateStatus = certificate
          ? (certificate.certificate_url ? 'generated' : 'ready_to_generate')
          : 'pending'

        progressData.push({
          participant_id: participant.id,
          first_name: participant.first_name,
          last_name: participant.last_name,
          email: participant.email,
          dni: participant.dni,
          area: participant.area,
          company_name: companyName,
          company_id: user.company_id!,
          course_id: course.id,
          course_title: course.title,
          course_image: null,
          activity_type: activityType,
          assigned_date: assignment.assigned_at,
          started_date: null,
          completed_date: null,
          progress,
          total_modules: 0,
          completed_modules: 0,
          total_lessons: totalLessons,
          completed_lessons: completedLessons,
          requires_evaluation: course.requires_evaluation,
          evaluation_status: evaluationStatus,
          evaluation_score: evaluationScore,
          evaluation_attempts: attempts.length,
          max_attempts: evaluation?.max_attempts || 0,
          signature_status: signatureStatus,
          certificate_status: certificateStatus,
          certificate_url: certificate?.certificate_url || null,
          certificate_date: null,
          last_activity: null
        })
      })

      setParticipantCourses(progressData)
      setHasLoadedData(true)
    } catch (error) {
      console.error('Error loading report data:', error)
      toast.error('Error al cargar datos del reporte')
    } finally {
      setIsLoadingData(false)
    }
  }

  const handleClearFilters = () => {
    setCourseFilter('all')
    setSearchTerm('')
    setStatusFilter('all')
    setParticipantCourses([])
    setFilteredParticipantCourses([])
    setHasLoadedData(false)
  }

  const isFullyCompleted = (item: ParticipantCourseProgress): boolean => {
    if (item.activity_type === 'attendance_only') return item.signature_status === 'signed'
    return item.progress === 100 && (!item.requires_evaluation || (
      item.evaluation_status === 'passed' && item.signature_status !== 'pending'
    ))
  }

  const hasStarted = (item: ParticipantCourseProgress): boolean => (
    item.progress > 0 || item.evaluation_attempts > 0 || item.signature_status === 'pending'
  )

  const getActivityTypeLabel = (activityType: ParticipantCourseProgress['activity_type']): string => {
    if (activityType === 'full_course') return 'Curso'
    if (activityType === 'topic') return 'Evaluación'
    return 'Lista de asistencia'
  }

  const applyFilters = () => {
    let filtered = participantCourses

    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      filtered = filtered.filter(p =>
        p.first_name.toLowerCase().includes(term) ||
        p.last_name.toLowerCase().includes(term) ||
        p.email.toLowerCase().includes(term) ||
        p.dni?.toLowerCase().includes(term) ||
        p.course_title.toLowerCase().includes(term)
      )
    }

    if (statusFilter !== 'all') {
      filtered = filtered.filter(item => {
        if (statusFilter === 'completed') return isFullyCompleted(item)
        if (statusFilter === 'in_progress') return !isFullyCompleted(item) && hasStarted(item)
        if (statusFilter === 'not_started') return !isFullyCompleted(item) && !hasStarted(item)
        return true
      })
    }

    if (courseFilter !== 'all') {
      filtered = filtered.filter(p => p.course_id === courseFilter)
    }

    setFilteredParticipantCourses(filtered)
  }

  const handleExport = async () => {
    if (filteredParticipantCourses.length === 0) {
      toast.error('No hay datos para exportar')
      return
    }

    setIsExporting(true)
    try {
      // Crear datos de la empresa para el reporte
      const companies = [{
        company_id: user!.company_id!,
        company_name: companyName,
        total_participants: new Set(participantCourses.map(p => p.participant_id)).size,
        avg_progress: participantCourses.length > 0
          ? Math.round(participantCourses.reduce((sum, p) => sum + p.progress, 0) / participantCourses.length)
          : 0,
        total_certificates: participantCourses.filter(p => p.certificate_status === 'generated').length,
        total_courses_assigned: participantCourses.length
      }]

      await exportReportsToExcel(filteredParticipantCourses, companies)
      toast.success('Reporte exportado exitosamente')
    } catch (error) {
      console.error('Error exporting:', error)
      toast.error('Error al exportar reporte')
    } finally {
      setIsExporting(false)
    }
  }

  const getStatusBadge = (progress: number, requiresEval: boolean, evalStatus: string) => {
    if (progress === 100 && (!requiresEval || evalStatus === 'passed')) {
      return (
        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
          <CheckCircle className="w-3 h-3 mr-1" />
          Completado
        </span>
      )
    }
    if (progress > 0) {
      return (
        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
          <Clock className="w-3 h-3 mr-1" />
          En Progreso
        </span>
      )
    }
    return (
      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
        <XCircle className="w-3 h-3 mr-1" />
        No Iniciado
      </span>
    )
  }

  const stats = {
    totalAssignments: participantCourses.length,
    completed: participantCourses.filter(isFullyCompleted).length,
    inProgress: participantCourses.filter(item => !isFullyCompleted(item) && hasStarted(item)).length,
    notStarted: participantCourses.filter(item => !isFullyCompleted(item) && !hasStarted(item)).length,
    avgProgress: participantCourses.length > 0
      ? Math.round(participantCourses.reduce((sum, p) => sum + p.progress, 0) / participantCourses.length)
      : 0,
    certificatesGenerated: participantCourses.filter(p => p.certificate_status === 'generated').length
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-800"></div>
      </div>
    )
  }

  if (!user?.company_id) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-600">No tienes una empresa asignada. Contacta al administrador.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Reportes</h1>
          <p className="text-slate-600">Estadísticas y progreso de {companyName}</p>
        </div>
        <div className="flex gap-3">
          {hasLoadedData && (
            <>
              <button
                onClick={handleExport}
                disabled={isExporting || filteredParticipantCourses.length === 0}
                className="inline-flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
              >
                <Download className="w-5 h-5 mr-2" />
                {isExporting ? 'Exportando...' : 'Exportar Excel'}
              </button>
              <button
                onClick={handleClearFilters}
                className="inline-flex items-center px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-lg font-medium transition-colors"
              >
                <X className="w-5 h-5 mr-2" />
                Nueva Consulta
              </button>
            </>
          )}
        </div>
      </div>

      {hasLoadedData && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl shadow-sm border p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Total Asignaciones</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{stats.totalAssignments}</p>
              </div>
              <BookOpen className="w-10 h-10 text-blue-500" />
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Completados</p>
                <p className="text-2xl font-bold text-green-600 mt-1">{stats.completed}</p>
              </div>
              <CheckCircle className="w-10 h-10 text-green-500" />
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Progreso Promedio</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{stats.avgProgress}%</p>
              </div>
              <ClipboardCheck className="w-10 h-10 text-slate-500" />
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Certificados</p>
                <p className="text-2xl font-bold text-yellow-600 mt-1">{stats.certificatesGenerated}</p>
              </div>
              <Award className="w-10 h-10 text-yellow-500" />
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border p-4 sm:p-6">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Curso {courseFilter === 'all' && <span className="text-red-600">*</span>}
            </label>
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              disabled={hasLoadedData}
              className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500 ${
                courseFilter === 'all' ? 'border-red-300' : 'border-slate-300'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              <option value="all">Selecciona un curso</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>

          {!hasLoadedData && (
            <div className="flex items-center justify-between pt-2 border-t">
              <div className="flex items-center text-sm text-slate-600">
                <HelpCircle className="w-4 h-4 mr-2" />
                Selecciona un curso para generar el reporte
              </div>
              <button
                onClick={loadReportData}
                disabled={isLoadingData || courseFilter === 'all'}
                className="inline-flex items-center px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoadingData ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Generando...
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5 mr-2" />
                    Generar Reporte
                  </>
                )}
              </button>
            </div>
          )}

          {hasLoadedData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Buscar participante..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-slate-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-slate-500"
              >
                <option value="all">Todos los estados</option>
                <option value="completed">Completados</option>
                <option value="in_progress">En progreso</option>
                <option value="not_started">No iniciados</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {!hasLoadedData ? (
        <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="text-center py-16 px-4">
            <div className="mx-auto w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6">
              <Filter className="w-12 h-12 text-slate-400" />
            </div>
            <h3 className="text-xl font-semibold text-slate-800 mb-2">
              Listo para generar tu reporte
            </h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">
              Selecciona un curso arriba y haz clic en "Generar Reporte" para ver el progreso de tus participantes
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-lg mx-auto">
              <div className="flex items-start">
                <HelpCircle className="w-5 h-5 text-blue-600 mr-3 mt-0.5 flex-shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-medium text-blue-900 mb-2">Instrucciones</p>
                  <ul className="text-sm text-blue-800 space-y-1">
                    <li>1. Selecciona un curso de la lista</li>
                    <li>2. Haz clic en "Generar Reporte"</li>
                    <li>3. Visualiza y exporta los resultados</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full" style={{minWidth: '900px'}}>
              <thead className="bg-slate-50 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Participante
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Curso
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Seguimiento
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Tipo
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Evaluación
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">
                  Certificado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredParticipantCourses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No se encontraron resultados
                  </td>
                </tr>
              ) : (
                filteredParticipantCourses.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="px-4 py-4">
                      <div className="flex items-center">
                        <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-slate-600" />
                        </div>
                        <div className="ml-3">
                          <div className="text-sm font-medium text-slate-900">
                            {item.first_name} {item.last_name}
                          </div>
                          <div className="text-xs text-slate-500">{item.dni || 'Sin DNI'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-slate-900">{item.course_title}</div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center">
                        <div className="w-24 bg-slate-200 rounded-full h-2 mr-2">
                          <div
                            className={`h-2 rounded-full ${
                              item.progress === 100 ? 'bg-green-500' : 'bg-blue-500'
                            }`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="text-sm font-medium text-slate-700">{item.progress}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm font-medium text-slate-600">{getActivityTypeLabel(item.activity_type)}</div>
                      {item.activity_type === 'full_course' && (
                        <div className="text-xs text-slate-500 mt-1">{item.completed_lessons}/{item.total_lessons} lecciones</div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {item.activity_type === 'attendance_only' ? (
                        <span className={`text-xs font-medium ${item.signature_status === 'signed' ? 'text-green-600' : 'text-amber-600'}`}>
                          {item.signature_status === 'signed' ? 'Firmado' : 'Pendiente de firma'}
                        </span>
                      ) : item.requires_evaluation ? (
                        <div>
                          {item.evaluation_status === 'passed' && (
                            <span className="text-xs text-green-600 font-medium">
                              Aprobado ({item.evaluation_score}%)
                            </span>
                          )}
                          {item.evaluation_status === 'failed' && (
                            <span className="text-xs text-red-600 font-medium">
                              No aprobado
                            </span>
                          )}
                          {item.evaluation_status === 'pending' && (
                            <span className="text-xs text-slate-600">Pendiente</span>
                          )}
                          {item.evaluation_status === 'not_started' && (
                            <span className="text-xs text-slate-400">No iniciado</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No requerida</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {item.certificate_status === 'generated' && item.certificate_url ? (
                        <a
                          href={item.certificate_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center text-green-600 hover:text-green-800"
                        >
                          <Award className="w-4 h-4 mr-1" />
                          <span className="text-xs">Ver</span>
                        </a>
                      ) : item.certificate_status === 'ready_to_generate' || isEligibleForCertificate(item) ? (
                        <button
                          onClick={() => handleGenerateSingleCertificate(item.participant_id, item.course_id)}
                          disabled={generatingCertificate === `${item.participant_id}-${item.course_id}`}
                          className="inline-flex items-center text-xs text-amber-600 hover:text-amber-800 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {generatingCertificate === `${item.participant_id}-${item.course_id}` ? (
                            <>
                              <Clock className="w-3 h-3 mr-1 animate-spin" />
                              Generando...
                            </>
                          ) : (
                            <>
                              <Award className="w-4 h-4 mr-1" />
                              Generar
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Pendiente</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
