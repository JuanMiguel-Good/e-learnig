import React, { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  ClipboardCheck,
  Building2,
  User,
  Search,
  Download,
  TrendingUp,
  Award,
  BookOpen,
  CheckCircle,
  Clock,
  XCircle,
  FileText,
  Mail,
  Filter,
  X,
  HelpCircle,
  PackageOpen
} from 'lucide-react'
import toast from 'react-hot-toast'
import { exportReportsToExcel } from '../../lib/reportsExporter'
import { CertificateBulkDownloader } from '../../lib/certificateBulkDownloader'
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

interface CompanyStats {
  company_id: string
  company_name: string
  total_participants: number
  avg_progress: number
  total_certificates: number
  total_courses_assigned: number
}

interface CourseDetail {
  course_id: string
  course_title: string
  course_image: string | null
  progress: number
  total_modules: number
  completed_modules: number
  total_lessons: number
  completed_lessons: number
  evaluation_status: 'not_started' | 'passed' | 'failed' | 'pending'
  evaluation_score: number | null
  evaluation_attempts: number
  max_attempts: number
  signature_status: 'signed' | 'pending' | 'not_required'
  certificate_status: 'generated' | 'ready_to_generate' | 'pending'
  certificate_url: string | null
  certificate_date: string | null
  assigned_date: string
  started_date: string | null
  completed_date: string | null
}

const REPORT_PAGE_SIZE = 1000

const fetchAllPages = async <T,>(
  fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> => {
  const rows: T[] = []
  let from = 0

  while (true) {
    const { data, error } = await fetchPage(from, from + REPORT_PAGE_SIZE - 1)
    if (error) throw error

    const page = data || []
    rows.push(...page)

    if (page.length < REPORT_PAGE_SIZE) return rows
    from += REPORT_PAGE_SIZE
  }
}

export default function ReportsManagement() {
  const [participantCourses, setParticipantCourses] = useState<ParticipantCourseProgress[]>([])
  const [filteredParticipantCourses, setFilteredParticipantCourses] = useState<ParticipantCourseProgress[]>([])
  const [companies, setCompanies] = useState<CompanyStats[]>([])
  const [courses, setCourses] = useState<any[]>([])
  const [isLoadingCourses, setIsLoadingCourses] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'not_started'>('all')
  const [companyFilter, setCompanyFilter] = useState<string>('all')
  const [courseFilter, setCourseFilter] = useState<string>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingData, setIsLoadingData] = useState(false)
  const [hasLoadedData, setHasLoadedData] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isDownloadingCertificates, setIsDownloadingCertificates] = useState(false)
  const tableScrollRef = React.useRef<HTMLDivElement>(null)
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0, percentage: 0 })
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [showProgressModal, setShowProgressModal] = useState(false)
  const [isGeneratingCertificates, setIsGeneratingCertificates] = useState(false)
  const [generationProgress, setGenerationProgress] = useState({ current: 0, total: 0, userName: '', courseName: '' })
  const [showGenerationModal, setShowGenerationModal] = useState(false)
  const [generatingSingleCertificate, setGeneratingSingleCertificate] = useState<string | null>(null)

  useEffect(() => {
    loadInitialData()
  }, [])

  useEffect(() => {
    applyFilters()
  }, [participantCourses, searchTerm, statusFilter, companyFilter, courseFilter])

  useEffect(() => {
    const handleScroll = () => {
      const container = tableScrollRef.current
      if (!container) return

      const hasScrollLeft = container.scrollLeft > 10
      const hasScrollRight = container.scrollLeft < container.scrollWidth - container.clientWidth - 10

      if (hasScrollLeft) {
        container.classList.add('has-scroll-left')
      } else {
        container.classList.remove('has-scroll-left')
      }

      if (hasScrollRight) {
        container.classList.add('has-scroll-right')
      } else {
        container.classList.remove('has-scroll-right')
      }
    }

    const container = tableScrollRef.current
    if (container) {
      handleScroll()
      container.addEventListener('scroll', handleScroll)
      window.addEventListener('resize', handleScroll)

      return () => {
        container.removeEventListener('scroll', handleScroll)
        window.removeEventListener('resize', handleScroll)
      }
    }
  }, [filteredParticipantCourses])

  const loadInitialData = async () => {
    try {
      setIsLoading(true)
      await Promise.all([
        loadCompaniesList(),
        loadCoursesList('all')
      ])
    } catch (error) {
      console.error('Error loading initial data:', error)
      toast.error('Error al cargar datos iniciales')
    } finally {
      setIsLoading(false)
    }
  }

  const loadCompaniesList = async () => {
    try {
      const { data: companiesData, error } = await supabase
        .from('companies')
        .select('id, razon_social')
        .order('razon_social')

      if (error) throw error

      const statsPromises = (companiesData || []).map(async (company) => {
        const companyParticipants = await fetchAllPages((from, to) =>
          supabase
            .from('users')
            .select('id')
            .eq('company_id', company.id)
            .in('role', ['participant', 'company_manager'])
            .range(from, to)
        )

        const participantIds = companyParticipants.map(p => p.id)

        const assignments = participantIds.length > 0
          ? await fetchAllPages((from, to) =>
              supabase
                .from('course_assignments')
                .select('course_id, user_id')
                .in('user_id', participantIds)
                .range(from, to)
            )
          : []

        const { count: certificatesCount } = await supabase
          .from('certificates')
          .select('*', { count: 'exact', head: true })
          .in('user_id', participantIds)

        return {
          company_id: company.id,
          company_name: company.razon_social,
          total_participants: participantIds.length,
          avg_progress: 0,
          total_certificates: certificatesCount || 0,
          total_courses_assigned: assignments.length
        }
      })

      const stats = await Promise.all(statsPromises)
      setCompanies(stats)
    } catch (error) {
      console.error('Error loading companies:', error)
      throw error
    }
  }

  const loadCoursesList = async (selectedCompanyId: string = 'all') => {
    try {
      const [allCoursesData, assignmentsData] = await Promise.all([
        fetchAllPages((from, to) =>
          supabase
            .from('courses')
            .select('id, title, requires_evaluation, image_url, activity_type')
            .order('title')
            .range(from, to)
        ),
        fetchAllPages((from, to) =>
          supabase
            .from('course_assignments')
            .select('course_id, user_id')
            .range(from, to)
        )
      ])

      let relevantAssignments = assignmentsData || []
      if (selectedCompanyId !== 'all') {
        const companyParticipants = await fetchAllPages((from, to) =>
          supabase
            .from('users')
            .select('id')
            .eq('company_id', selectedCompanyId)
            .in('role', ['participant', 'company_manager'])
            .range(from, to)
        )

        const participantIds = new Set(companyParticipants.map(participant => participant.id))
        relevantAssignments = relevantAssignments.filter(assignment => participantIds.has(assignment.user_id))
      }

      const assignedCourseIds = new Set(relevantAssignments.map(assignment => assignment.course_id))
      const coursesWithAssignments = (allCoursesData || []).filter(course => assignedCourseIds.has(course.id))

      setCourses(coursesWithAssignments)
    } catch (error) {
      console.error('Error loading courses:', error)
      throw error
    }
  }

  const handleCompanyChange = async (selectedCompanyId: string) => {
    setCompanyFilter(selectedCompanyId)
    setCourseFilter('all')
    setIsLoadingCourses(true)

    try {
      await loadCoursesList(selectedCompanyId)
    } catch (error) {
      toast.error('Error al cargar los cursos de la empresa')
    } finally {
      setIsLoadingCourses(false)
    }
  }

  const loadReportData = async () => {
    if (companyFilter === 'all' && courseFilter === 'all') {
      toast.error('Por favor selecciona al menos una empresa o un curso')
      return
    }

    try {
      setIsLoadingData(true)
      await loadParticipantsProgress()
      setHasLoadedData(true)
    } catch (error) {
      console.error('Error loading report data:', error)
      toast.error('Error al cargar datos del reporte')
    } finally {
      setIsLoadingData(false)
    }
  }

  const handleClearFilters = () => {
    setCompanyFilter('all')
    setCourseFilter('all')
    setSearchTerm('')
    setStatusFilter('all')
    setParticipantCourses([])
    setFilteredParticipantCourses([])
    setHasLoadedData(false)
  }

  const loadParticipantsProgress = async () => {
    try {
      const participants = await fetchAllPages((from, to) => {
        let query = supabase
          .from('users')
          .select('id, first_name, last_name, email, dni, area, company_id')
          .in('role', ['participant', 'company_manager'])
          .order('first_name')
          .range(from, to)

        if (companyFilter !== 'all') {
          query = query.eq('company_id', companyFilter)
        }

        return query
      })

      if (participants.length === 0) {
        setParticipantCourses([])
        return
      }

      const participantIds = participants.map(p => p.id)

      console.log('[DEBUG] Loading data for', participantIds.length, 'participants')
      console.log('[DEBUG] filtering by course:', courseFilter)

      const assignmentsQuery = (from: number, to: number) => {
        let query = supabase
          .from('course_assignments')
          .select('user_id, course_id, assigned_at')
          .in('user_id', participantIds)
          .range(from, to)

        if (courseFilter !== 'all') {
          console.log('[DEBUG] Applying course filter to query:', courseFilter)
          query = query.eq('course_id', courseFilter)
        }

        return query
      }

      const [
        companiesData,
        allAssignmentsData,
        allModules,
        allLessons,
        allLessonProgress,
        allEvaluations,
        allAttempts,
        allSignatures,
        allCertificates,
        allCoursesData
      ] = await Promise.all([
        fetchAllPages((from, to) => supabase.from('companies').select('id, razon_social').order('razon_social').range(from, to)),
        fetchAllPages(assignmentsQuery),
        fetchAllPages((from, to) => supabase.from('modules').select('id, course_id').range(from, to)),
        fetchAllPages((from, to) => supabase.from('lessons').select('id, module_id').range(from, to)),
        fetchAllPages((from, to) => supabase.from('lesson_progress').select('user_id, lesson_id, completed, completed_at').in('user_id', participantIds).range(from, to)),
        fetchAllPages((from, to) => supabase.from('evaluations').select('id, course_id, max_attempts, is_active').eq('is_active', true).range(from, to)),
        fetchAllPages((from, to) => supabase.from('evaluation_attempts').select('id, user_id, evaluation_id, passed, score, completed_at').in('user_id', participantIds).order('completed_at', { ascending: false }).range(from, to)),
        fetchAllPages((from, to) => supabase.from('attendance_signatures').select('user_id, course_id, evaluation_attempt_id').in('user_id', participantIds).range(from, to)),
        fetchAllPages((from, to) => supabase.from('certificates').select('user_id, course_id, certificate_url, completion_date').in('user_id', participantIds).order('completion_date', { ascending: false }).range(from, to)),
        fetchAllPages((from, to) => supabase.from('courses').select('id, title, requires_evaluation, image_url, activity_type').range(from, to))
      ])

      console.log('[DEBUG] Raw allAssignmentsData length:', allAssignmentsData?.length || 0)
      console.log('[DEBUG] Raw allCoursesData length:', allCoursesData?.length || 0)

      // Create courses map for quick lookups
      const coursesMap = new Map(allCoursesData?.map(c => [c.id, c]) || [])

      const primerosAuxiliosCourseId = '4ef212e9-ee8b-49d7-b01e-9a016bd512ca'
      const primerosAuxiliosRaw = allAssignmentsData?.filter((a: any) =>
        a.course_id === primerosAuxiliosCourseId
      ) || []
      console.log('[DEBUG] Primeros Auxilios assignments in raw data:', primerosAuxiliosRaw.length)
      if (primerosAuxiliosRaw.length > 0) {
        console.log('[DEBUG] Sample raw Primeros Auxilios assignment:', primerosAuxiliosRaw[0])
      }

      // Log unique course IDs
      const uniqueCourseIds = new Set(allAssignmentsData?.map((a: any) => a.course_id) || [])
      console.log('[DEBUG] Unique course IDs in assignments:', Array.from(uniqueCourseIds))

      const companiesMap = new Map(companiesData?.map(c => [c.id, c.razon_social]))
      const participantsMap = new Map(participants.map(p => [p.id, p]))

      const modulesByCourse = new Map<string, any[]>()
      allModules?.forEach(m => {
        if (!modulesByCourse.has(m.course_id)) modulesByCourse.set(m.course_id, [])
        modulesByCourse.get(m.course_id)!.push(m)
      })

      const lessonsByModule = new Map<string, any[]>()
      allLessons?.forEach(l => {
        if (!lessonsByModule.has(l.module_id)) lessonsByModule.set(l.module_id, [])
        lessonsByModule.get(l.module_id)!.push(l)
      })

      const progressByUserAndLesson = new Map<string, any>()
      allLessonProgress?.forEach(p => {
        progressByUserAndLesson.set(`${p.user_id}-${p.lesson_id}`, p)
      })

      const evaluationsByCourse = new Map<string, any>()
      allEvaluations?.forEach(e => {
        if (e.is_active) evaluationsByCourse.set(e.course_id, e)
      })

      const attemptsByUserAndEval = new Map<string, any[]>()
      allAttempts?.forEach(a => {
        const key = `${a.user_id}-${a.evaluation_id}`
        if (!attemptsByUserAndEval.has(key)) attemptsByUserAndEval.set(key, [])
        attemptsByUserAndEval.get(key)!.push(a)
      })

      const signaturesByUserAndAttempt = new Map<string, boolean>()
      const signaturesByUserAndCourse = new Map<string, boolean>()
      allSignatures?.forEach(s => {
        if (s.evaluation_attempt_id) {
          signaturesByUserAndAttempt.set(`${s.user_id}-${s.evaluation_attempt_id}`, true)
        } else if (s.course_id) {
          signaturesByUserAndCourse.set(`${s.user_id}-${s.course_id}`, true)
        }
      })

      const certificatesByUserAndCourse = new Map<string, any>()
      allCertificates?.forEach(c => {
        certificatesByUserAndCourse.set(`${c.user_id}-${c.course_id}`, c)
      })

      const allAssignments = (allAssignmentsData || []).map(assignment => {
        const participant = participantsMap.get(assignment.user_id)
        const courseInfo = coursesMap.get(assignment.course_id)
        return {
          ...assignment,
          users: participant,
          participant_company: companiesMap.get(participant?.company_id || '') || 'Sin empresa',
          courses: courseInfo
        }
      })

      console.log('[DEBUG] Total assignments to process:', allAssignments.length)
      const primerosAuxiliosAssignments = allAssignments.filter((a: any) =>
        a.courses?.title === 'Primeros Auxilios y respuesta ante emergencias'
      )
      console.log('[DEBUG] Primeros Auxilios assignments found:', primerosAuxiliosAssignments.length)

      const participantCoursesData = allAssignments.map((assignment: any) => {
        const participant = assignment.users
        const course = assignment.courses

        const modules = modulesByCourse.get(course.id) || []
        const moduleIds = modules.map(m => m.id)

        const lessons = moduleIds.flatMap(modId => lessonsByModule.get(modId) || [])
        const totalLessons = lessons.length

        const lessonProgressList = lessons.map(l => progressByUserAndLesson.get(`${participant.id}-${l.id}`)).filter(Boolean)
        const completedLessons = lessonProgressList.filter(p => p.completed).length

        const completedModulesSet = new Set<string>()
        lessonProgressList.filter(p => p.completed).forEach(p => {
          const lesson = lessons.find(l => l.id === p.lesson_id)
          if (lesson) completedModulesSet.add(lesson.module_id)
        })

        const completedProgressWithDates = lessonProgressList.filter(p => p.completed_at)
        const latestActivity = completedProgressWithDates.length > 0
          ? completedProgressWithDates.sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime())[0]?.completed_at
          : null

        const startedDate = completedProgressWithDates.length > 0
          ? completedProgressWithDates.sort((a, b) => new Date(a.completed_at).getTime() - new Date(b.completed_at).getTime())[0]?.completed_at
          : null

        let evaluationStatus: 'not_started' | 'passed' | 'failed' | 'pending' = 'not_started'
        let evaluationScore: number | null = null
        let evaluationAttempts = 0
        let maxAttempts = 0
        let signatureStatus: 'signed' | 'pending' | 'not_required' = 'not_required'
        let passedAttemptId: string | null = null

        if (course.requires_evaluation) {
          const evaluation = evaluationsByCourse.get(course.id)

          if (evaluation) {
            maxAttempts = evaluation.max_attempts
            const attempts = attemptsByUserAndEval.get(`${participant.id}-${evaluation.id}`) || []
            evaluationAttempts = attempts.length

            if (attempts.length > 0) {
              const passedAttempt = attempts.find(a => a.passed)
              if (passedAttempt) {
                evaluationStatus = 'passed'
                evaluationScore = passedAttempt.score
                passedAttemptId = passedAttempt.id

                const hasSigned = signaturesByUserAndAttempt.has(`${participant.id}-${passedAttemptId}`)
                signatureStatus = hasSigned ? 'signed' : 'pending'
              } else {
                evaluationStatus = 'failed'
                evaluationScore = attempts[0].score
              }
            }
          }
        }

        const certificate = certificatesByUserAndCourse.get(`${participant.id}-${course.id}`)

        const activityType = course.activity_type || 'full_course'
        let progress = 0

        if (activityType === 'attendance_only') {
          signatureStatus = signaturesByUserAndCourse.has(`${participant.id}-${course.id}`)
            ? 'signed'
            : 'pending'
          progress = signatureStatus === 'signed' ? 100 : 0
        } else if (activityType === 'topic') {
          progress = evaluationStatus === 'passed' ? 100 : 0
        } else {
          progress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0

          if (course.requires_evaluation && (evaluationStatus === 'passed' || certificate)) {
            progress = 100
          } else if (course.requires_evaluation && totalLessons > 0) {
            const lessonProgress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0
            if (lessonProgress === 100 && evaluationStatus === 'not_started') {
              evaluationStatus = 'pending'
            }
          }
        }

        let completedDate: string | null = null
        if (course.requires_evaluation) {
          if (evaluationStatus === 'passed') {
            completedDate = certificate?.completion_date || null
          }
        } else {
          if (progress === 100) {
            completedDate = latestActivity
          }
        }

        const isEligibleForCertificate = activityType === 'attendance_only'
          ? signatureStatus === 'signed'
          : activityType === 'topic'
            ? (course.requires_evaluation ? evaluationStatus === 'passed' : true)
            : (totalLessons === 0 || progress === 100) && (!course.requires_evaluation || evaluationStatus === 'passed')

        const certificateStatus: ParticipantCourseProgress['certificate_status'] = certificate?.certificate_url
          ? 'generated'
          : (isEligibleForCertificate ? 'ready_to_generate' : 'pending')

        return {
          participant_id: participant.id,
          first_name: participant.first_name,
          last_name: participant.last_name,
          email: participant.email,
          dni: participant.dni,
          area: participant.area,
          company_name: assignment.participant_company,
          company_id: participant.company_id || '',
          course_id: course.id,
          course_title: course.title,
          course_image: course.image_url,
          activity_type: activityType,
          assigned_date: assignment.assigned_at,
          started_date: startedDate,
          completed_date: completedDate,
          progress,
          total_modules: modules.length,
          completed_modules: completedModulesSet.size,
          total_lessons: totalLessons,
          completed_lessons: completedLessons,
          requires_evaluation: course.requires_evaluation,
          evaluation_status: evaluationStatus,
          evaluation_score: evaluationScore,
          evaluation_attempts: evaluationAttempts,
          max_attempts: maxAttempts,
          signature_status: signatureStatus,
          certificate_status: certificateStatus,
          certificate_url: certificate?.certificate_url || null,
          certificate_date: certificate?.completion_date || null,
          last_activity: latestActivity
        }
      })

      console.log('[DEBUG] Total participant courses data created:', participantCoursesData.length)
      const primerosAuxiliosData = participantCoursesData.filter((c: any) =>
        c.course_title === 'Primeros Auxilios y respuesta ante emergencias'
      )
      console.log('[DEBUG] Primeros Auxilios in final data:', primerosAuxiliosData.length)
      if (primerosAuxiliosData.length > 0) {
        console.log('[DEBUG] Sample Primeros Auxilios data:', primerosAuxiliosData[0])
      }

      setParticipantCourses(participantCoursesData)
    } catch (error) {
      console.error('Error loading participants progress:', error)
      throw error
    }
  }


  const isFullyCompleted = (item: ParticipantCourseProgress): boolean => {
    if (item.activity_type === 'attendance_only') return item.signature_status === 'signed'

    const evaluationComplete = !item.requires_evaluation || (
      item.evaluation_status === 'passed' && item.signature_status !== 'pending'
    )

    return item.progress === 100 && evaluationComplete
  }

  const hasStarted = (item: ParticipantCourseProgress): boolean => (
    item.progress > 0 || item.evaluation_attempts > 0 || item.signature_status === 'pending'
  )

  const getActivityTypeLabel = (activityType: ParticipantCourseProgress['activity_type']): string => {
    if (activityType === 'full_course') return 'Curso'
    if (activityType === 'topic') return 'Evaluación'
    return 'Lista de asistencia'
  }

  const getFollowUpStatus = (item: ParticipantCourseProgress): string => {
    if (isFullyCompleted(item)) return 'Completado'
    if (item.activity_type === 'attendance_only') return 'Pendiente de firma'
    if (item.evaluation_status === 'failed' && item.evaluation_attempts >= item.max_attempts) return 'Intentos agotados'
    if (item.evaluation_status === 'pending') return 'Evaluación pendiente'
    if (hasStarted(item)) return 'En progreso'
    return 'No iniciado'
  }

  const applyFilters = () => {
    let filtered = [...participantCourses]

    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      filtered = filtered.filter(p =>
        p.first_name.toLowerCase().includes(term) ||
        p.last_name.toLowerCase().includes(term) ||
        p.email.toLowerCase().includes(term) ||
        p.dni?.toLowerCase().includes(term) ||
        p.company_name.toLowerCase().includes(term) ||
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

    if (companyFilter !== 'all') {
      filtered = filtered.filter(p => p.company_id === companyFilter)
    }

    // Courses are now loaded in loadParticipantsProgress directly from assignments

    if (courseFilter !== 'all') {
      console.log('[DEBUG] Filtering by course:', courseFilter)
      console.log('[DEBUG] Before course filter:', filtered.length)
      filtered = filtered.filter(p => p.course_id === courseFilter)
      console.log('[DEBUG] After course filter:', filtered.length)
      if (courseFilter === '4ef212e9-ee8b-49d7-b01e-9a016bd512ca') {
        console.log('[DEBUG] Filtering for Primeros Auxilios, results:', filtered.length)
        if (filtered.length > 0) {
          console.log('[DEBUG] Sample filtered data:', filtered[0])
        }
      }
    }

    setFilteredParticipantCourses(filtered)
  }

  const handleExport = async () => {
    try {
      setIsExporting(true)
      await exportReportsToExcel(filteredParticipantCourses, companies)
      toast.success('Reporte exportado correctamente')
    } catch (error) {
      console.error('Error exporting report:', error)
      toast.error('Error al exportar reporte')
    } finally {
      setIsExporting(false)
    }
  }

  const getAvailableCertificates = () => {
    return filteredParticipantCourses.filter(
      (p) => p.certificate_status === 'generated' && p.certificate_url
    )
  }

  const handleBulkDownloadClick = () => {
    const availableCertificates = getAvailableCertificates()
    if (availableCertificates.length === 0) {
      toast.error('No hay certificados disponibles para descargar')
      return
    }
    setShowConfirmModal(true)
  }

  const handleConfirmDownload = async () => {
    setShowConfirmModal(false)
    const availableCertificates = getAvailableCertificates()

    if (availableCertificates.length === 0) {
      return
    }

    try {
      setIsDownloadingCertificates(true)
      setShowProgressModal(true)
      setDownloadProgress({ current: 0, total: availableCertificates.length, percentage: 0 })

      const certificateData = availableCertificates.map((cert) => ({
        participant_id: cert.participant_id,
        first_name: cert.first_name,
        last_name: cert.last_name,
        dni: cert.dni,
        course_title: cert.course_title,
        certificate_url: cert.certificate_url!
      }))

      const result = await CertificateBulkDownloader.downloadCertificatesAsZip(
        certificateData,
        (progress) => {
          setDownloadProgress(progress)
        }
      )

      setShowProgressModal(false)

      if (result.failureCount > 0) {
        toast.success(
          `${result.successCount} de ${result.total} certificados descargados correctamente`
        )
      } else {
        toast.success('Todos los certificados se descargaron correctamente')
      }
    } catch (error) {
      console.error('Error downloading certificates:', error)
      setShowProgressModal(false)
      toast.error('Error al descargar certificados')
    } finally {
      setIsDownloadingCertificates(false)
      setDownloadProgress({ current: 0, total: 0, percentage: 0 })
    }
  }

  const handleGeneratePendingCertificates = async () => {
    const pendingCertificates = participantCourses.filter(p => p.certificate_status === 'ready_to_generate')
    const pendingCount = pendingCertificates.length

    if (pendingCount === 0) {
      toast.error('No hay certificados pendientes de generar')
      return
    }

    const confirmed = window.confirm(
      `¿Desea generar automáticamente ${pendingCount} certificados pendientes? Este proceso puede tomar varios minutos.`
    )

    if (!confirmed) return

    try {
      setIsGeneratingCertificates(true)
      setShowGenerationModal(true)
      setGenerationProgress({ current: 0, total: pendingCount, userName: '', courseName: '' })

      let success = 0
      let failed = 0

      for (let index = 0; index < pendingCertificates.length; index++) {
        const item = pendingCertificates[index]
        setGenerationProgress({
          current: index + 1,
          total: pendingCount,
          userName: `${item.first_name} ${item.last_name}`,
          courseName: item.course_title
        })

        try {
          const url = await CertificateBulkGenerator.generateSingleCertificate(item.participant_id, item.course_id)
          success++
          setParticipantCourses(previous => previous.map(course =>
            course.participant_id === item.participant_id && course.course_id === item.course_id
              ? { ...course, certificate_status: 'generated', certificate_url: url }
              : course
          ))
        } catch (error) {
          failed++
          console.error(`Error generando certificado para ${item.first_name} ${item.last_name} - ${item.course_title}:`, error)
        }
      }

      setShowGenerationModal(false)

      if (failed > 0) {
        toast.success(`${success} certificados generados correctamente, ${failed} fallaron`)
      } else {
        toast.success(`Todos los ${success} certificados se generaron correctamente`)
      }

      await loadReportData()
    } catch (error) {
      console.error('Error generating certificates:', error)
      setShowGenerationModal(false)
      toast.error('Error al generar certificados')
    } finally {
      setIsGeneratingCertificates(false)
      setGenerationProgress({ current: 0, total: 0, userName: '', courseName: '' })
    }
  }

  const isAdminEligibleForCertificate = (item: ParticipantCourseProgress): boolean => {
    if (item.certificate_status === 'generated') return false
    if (item.activity_type === 'attendance_only') {
      return item.signature_status === 'signed'
    }
    if (item.activity_type === 'topic') {
      return item.requires_evaluation ? item.evaluation_status === 'passed' : true
    }
    const lessonsDone = item.total_lessons === 0 || item.progress === 100
    const evalDone = !item.requires_evaluation || item.evaluation_status === 'passed'
    return lessonsDone && evalDone
  }

  const handleGenerateSingleCertificate = async (participantId: string, courseId: string) => {
    const key = `${participantId}-${courseId}`
    setGeneratingSingleCertificate(key)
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
      setGeneratingSingleCertificate(null)
    }
  }

  const getProgressColor = (progress: number) => {
    if (progress === 100) return 'text-green-600 bg-green-100'
    if (progress > 0) return 'text-blue-600 bg-blue-100'
    return 'text-slate-600 bg-slate-100'
  }

  const getEvaluationStatusBadge = (status: string) => {
    switch (status) {
      case 'passed':
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 flex items-center">
          <CheckCircle className="w-3 h-3 mr-1" /> Aprobada
        </span>
      case 'failed':
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700 flex items-center">
          <XCircle className="w-3 h-3 mr-1" /> Reprobada
        </span>
      case 'pending':
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700 flex items-center">
          <Clock className="w-3 h-3 mr-1" /> Pendiente
        </span>
      default:
        return <span className="px-2 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
          No iniciada
        </span>
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-800"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6 w-full max-w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Reportes y Seguimiento</h1>
          <p className="text-slate-600">Monitorea el progreso de todos los participantes</p>
        </div>
        <div className="flex gap-3">
          {hasLoadedData && (
            <>
              <button
                onClick={handleGeneratePendingCertificates}
                disabled={isGeneratingCertificates || isDownloadingCertificates || isExporting || participantCourses.filter(p => p.certificate_status === 'ready_to_generate').length === 0}
                className="inline-flex items-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title={`Generar ${participantCourses.filter(p => p.certificate_status === 'ready_to_generate').length} certificados pendientes`}
              >
                {isGeneratingCertificates ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Generando...
                  </>
                ) : (
                  <>
                    <Award className="w-5 h-5 mr-2" />
                    Generar Certificados
                  </>
                )}
              </button>
              <button
                onClick={handleBulkDownloadClick}
                disabled={isDownloadingCertificates || isExporting || isGeneratingCertificates || getAvailableCertificates().length === 0}
                className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isDownloadingCertificates ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Descargando...
                  </>
                ) : (
                  <>
                    <PackageOpen className="w-5 h-5 mr-2" />
                    Descargar Certificados
                  </>
                )}
              </button>
              <button
                onClick={handleExport}
                disabled={isExporting || isDownloadingCertificates || isGeneratingCertificates}
                className="inline-flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
              >
                {isExporting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Exportando...
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5 mr-2" />
                    Exportar a Excel
                  </>
                )}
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
        <div className="bg-white rounded-xl shadow-sm border p-4 sm:p-6 w-full">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-blue-600 font-medium">Total Asignaciones</p>
                        <p className="text-2xl font-bold text-blue-900">{participantCourses.length}</p>
                      </div>
                      <BookOpen className="w-8 h-8 text-blue-600 flex-shrink-0 ml-2" />
                    </div>
                  </div>

                  <div className="bg-green-50 rounded-lg p-4 border border-green-200">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-green-600 font-medium">Cursos Completados</p>
                        <p className="text-2xl font-bold text-green-900">
                          {participantCourses.filter(p => p.progress === 100 && (p.requires_evaluation ? p.evaluation_status === 'passed' : true)).length}
                        </p>
                      </div>
                      <CheckCircle className="w-8 h-8 text-green-600 flex-shrink-0 ml-2" />
                    </div>
                  </div>

                  <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-yellow-600 font-medium">Certificados Generados</p>
                        <p className="text-2xl font-bold text-yellow-900">
                          {participantCourses.filter(p => p.certificate_status === 'generated').length}
                        </p>
                      </div>
                      <Award className="w-8 h-8 text-yellow-600 flex-shrink-0 ml-2" />
                    </div>
                  </div>

                  <div className="bg-amber-50 rounded-lg p-4 border border-amber-200">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-amber-600 font-medium">Listos para Generar</p>
                        <p className="text-2xl font-bold text-amber-900">
                          {participantCourses.filter(p => p.certificate_status === 'ready_to_generate').length}
                        </p>
                      </div>
                      <Award className="w-8 h-8 text-amber-600 flex-shrink-0 ml-2" />
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-600 font-medium">Progreso Promedio</p>
                        <p className="text-2xl font-bold text-slate-900">
                          {participantCourses.length > 0
                            ? Math.round(participantCourses.reduce((sum, p) => sum + p.progress, 0) / participantCourses.length)
                            : 0}%
                        </p>
                      </div>
                      <TrendingUp className="w-8 h-8 text-slate-600 flex-shrink-0 ml-2" />
                    </div>
                  </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border p-4 sm:p-6 w-full">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Empresa {companyFilter === 'all' && courseFilter === 'all' && <span className="text-red-600">*</span>}
              </label>
              <select
                value={companyFilter}
                onChange={(e) => void handleCompanyChange(e.target.value)}
                disabled={hasLoadedData || isLoadingCourses}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500 text-sm truncate ${
                  companyFilter === 'all' && courseFilter === 'all' ? 'border-red-300' : 'border-slate-300'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <option value="all">Todas las empresas</option>
                {companies.map((company) => (
                  <option key={company.company_id} value={company.company_id}>
                    {company.company_name} ({company.total_courses_assigned} asignaciones)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Curso {companyFilter === 'all' && courseFilter === 'all' && <span className="text-red-600">*</span>}
              </label>
              <select
                value={courseFilter}
                onChange={(e) => {
                  const selectedCourseId = e.target.value
                  console.log('[DEBUG] Course filter changed to:', selectedCourseId)
                  const selectedCourse = courses.find(c => c.id === selectedCourseId)
                  if (selectedCourse) {
                    console.log('[DEBUG] Selected course:', selectedCourse.title, selectedCourse.id)
                  }
                  setCourseFilter(selectedCourseId)
                }}
                disabled={hasLoadedData || isLoadingCourses}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500 text-sm truncate ${
                  companyFilter === 'all' && courseFilter === 'all' ? 'border-red-300' : 'border-slate-300'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <option value="all">{isLoadingCourses ? 'Cargando cursos...' : 'Todos los cursos'}</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!hasLoadedData && (
            <div className="flex items-center justify-between pt-2 border-t">
              <div className="flex items-center text-sm text-slate-600">
                <HelpCircle className="w-4 h-4 mr-2" />
                Selecciona al menos una empresa o un curso para generar el reporte
              </div>
              <button
                onClick={loadReportData}
                disabled={isLoadingData || (companyFilter === 'all' && courseFilter === 'all')}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-2 border-t">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Buscar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500 text-sm"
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
        <div className="bg-white rounded-xl shadow-sm border w-full overflow-hidden">
          <div className="text-center py-16 px-4">
            <div className="mx-auto w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6">
              <Filter className="w-12 h-12 text-slate-400" />
            </div>
            <h3 className="text-xl font-semibold text-slate-800 mb-2">
              Listo para generar tu reporte
            </h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">
              Selecciona los filtros necesarios arriba y haz clic en "Generar Reporte" para ver los datos de progreso
            </p>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-lg mx-auto">
              <div className="flex items-start">
                <HelpCircle className="w-5 h-5 text-blue-600 mr-3 mt-0.5 flex-shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-medium text-blue-900 mb-2">Instrucciones</p>
                  <ul className="text-sm text-blue-800 space-y-1">
                    <li>1. Selecciona una empresa, un curso, o ambos</li>
                    <li>2. Haz clic en "Generar Reporte"</li>
                    <li>3. Visualiza y exporta los resultados</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border w-full overflow-hidden">
          <div className="max-h-[70vh] overflow-auto w-full">
            <div ref={tableScrollRef} className="min-w-full">
              <table className="w-full table-compact divide-y divide-slate-200" style={{minWidth: '1200px'}}>
                      <thead className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[200px] bg-slate-50">
                          Participante
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[160px] bg-slate-50">
                          Empresa
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[220px] bg-slate-50">
                          Curso
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap col-status bg-slate-50">
                          Tipo de actividad
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap col-status bg-slate-50">
                          Seguimiento
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap col-status bg-slate-50">
                          Evaluación
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap col-status bg-slate-50">
                          Certificado
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider whitespace-nowrap col-status bg-slate-50">
                          Estado
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                    {filteredParticipantCourses.map((item, index) => (
                      <tr key={`${item.participant_id}-${item.course_id}-${index}`} className="hover:bg-slate-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-slate-900">
                              {item.first_name} {item.last_name}
                            </div>
                            <div className="text-sm text-slate-500">{item.email}</div>
                            {item.dni && (
                              <div className="text-xs text-slate-400">DNI: {item.dni}</div>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="text-sm text-slate-900">{item.company_name}</div>
                          {item.area && (
                            <div className="text-xs text-slate-500">{item.area}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-slate-900">{item.course_title}</div>
                          <div className="text-xs text-slate-500 mt-1">
                            {item.activity_type === 'full_course' && `${item.total_lessons} lecciones • ${item.completed_lessons} completadas`}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span className="text-xs font-medium text-slate-600">{getActivityTypeLabel(item.activity_type)}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex flex-col items-center">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getProgressColor(item.progress)}`}>
                              {item.progress}%
                            </span>
                            <div className="w-16 bg-slate-200 rounded-full h-1.5 mt-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  item.progress === 100
                                    ? 'bg-green-500'
                                    : item.progress > 0
                                    ? 'bg-blue-500'
                                    : 'bg-slate-400'
                                }`}
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          {item.activity_type === 'attendance_only' ? (
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${item.signature_status === 'signed' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                              {item.signature_status === 'signed' ? 'Firmado' : 'Pendiente de firma'}
                            </span>
                          ) : item.requires_evaluation ? (
                            <div className="flex flex-col items-center">
                              {getEvaluationStatusBadge(item.evaluation_status)}
                              {item.evaluation_score !== null && (
                                <div className="text-xs text-slate-500 mt-1">
                                  Nota: {item.evaluation_score}%
                                </div>
                              )}
                              {item.evaluation_attempts > 0 && (
                                <div className="text-xs text-slate-400 mt-1">
                                  {item.evaluation_attempts}/{item.max_attempts}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No req.</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          {item.certificate_status === 'generated' ? (
                            <a
                              href={item.certificate_url || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center text-green-600 hover:text-green-800"
                            >
                              <Award className="w-4 h-4 mr-1" />
                              <span className="text-xs">Ver</span>
                            </a>
                          ) : (item.certificate_status === 'ready_to_generate' || isAdminEligibleForCertificate(item)) ? (
                            <button
                              onClick={() => handleGenerateSingleCertificate(item.participant_id, item.course_id)}
                              disabled={generatingSingleCertificate === `${item.participant_id}-${item.course_id}`}
                              className="inline-flex items-center text-xs text-amber-600 hover:text-amber-800 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {generatingSingleCertificate === `${item.participant_id}-${item.course_id}` ? (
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
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            isFullyCompleted(item)
                              ? 'bg-green-100 text-green-700'
                              : hasStarted(item)
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {getFollowUpStatus(item)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    </tbody>
              </table>
            </div>
          </div>

          {filteredParticipantCourses.length === 0 && (
            <div className="text-center py-12">
              <BookOpen className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-2 text-sm font-medium text-slate-900">No hay asignaciones</h3>
              <p className="mt-1 text-sm text-slate-500">
                {searchTerm || statusFilter !== 'all'
                  ? 'No hay resultados para la búsqueda o el estado seleccionado.'
                  : companyFilter !== 'all' && courseFilter !== 'all'
                    ? 'La empresa seleccionada no tiene participantes asignados a este curso.'
                    : companyFilter !== 'all'
                      ? 'La empresa seleccionada no tiene asignaciones disponibles.'
                      : courseFilter !== 'all'
                        ? 'Ningún participante tiene asignado este curso.'
                        : 'No hay cursos asignados a participantes para los filtros seleccionados.'}
              </p>
            </div>
          )}
        </div>
      )}

      {showConfirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-start mb-4">
              <div className="flex-shrink-0">
                <PackageOpen className="w-6 h-6 text-blue-600" />
              </div>
              <div className="ml-3 flex-1">
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Descargar Certificados
                </h3>
                <p className="text-sm text-slate-600 mb-4">
                  Se descargarán <strong>{getAvailableCertificates().length} certificados</strong> en formato PDF.
                  Este proceso puede tomar varios minutos dependiendo de la cantidad de certificados.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDownload}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
              >
                Descargar
              </button>
            </div>
          </div>
        </div>
      )}

      {showProgressModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Descargando Certificados
              </h3>
              <p className="text-sm text-slate-600 mb-4">
                Procesando certificado {downloadProgress.current} de {downloadProgress.total}
              </p>
              <div className="w-full bg-slate-200 rounded-full h-2.5 mb-2">
                <div
                  className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${downloadProgress.percentage}%` }}
                ></div>
              </div>
              <p className="text-sm font-medium text-slate-700">
                {downloadProgress.percentage}%
              </p>
            </div>
          </div>
        </div>
      )}

      {showGenerationModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full mx-4 p-6">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-600 mx-auto mb-4"></div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Generando Certificados
              </h3>
              <p className="text-sm text-slate-600 mb-2">
                Procesando certificado {generationProgress.current} de {generationProgress.total}
              </p>
              {generationProgress.userName && (
                <p className="text-xs text-slate-500 mb-4 truncate px-4">
                  {generationProgress.userName} - {generationProgress.courseName}
                </p>
              )}
              <div className="w-full bg-slate-200 rounded-full h-2.5 mb-2">
                <div
                  className="bg-amber-600 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${(generationProgress.current / generationProgress.total) * 100}%` }}
                ></div>
              </div>
              <p className="text-sm font-medium text-slate-700">
                {Math.round((generationProgress.current / generationProgress.total) * 100)}%
              </p>
              <p className="text-xs text-slate-500 mt-4">
                Este proceso puede tomar varios minutos. Por favor no cierre esta ventana.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
