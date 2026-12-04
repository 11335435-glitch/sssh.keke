import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  BookOpen,
  MessageSquare,
  PlusCircle,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Sparkles,
  Award,
  GraduationCap,
  Send,
  FolderPlus,
  HeartHandshake,
  Lock,
  Unlock,
  Edit3,
  Trash2,
  Users,
  Calendar,
  Layers,
  GitMerge,
  Flag,
  Check,
  ChevronDown
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  onSnapshot
} from 'firebase/firestore';

// ============================================================================
// 【雲端資料庫設定區】
// 已填入松山高中「課課相傳 (sssh-keke)」專屬 Firebase 雲端資料庫金鑰！
// ============================================================================
const MANUAL_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBEXd-sudvtQ4ofAKktGuqEbGzPwFFf1r0",
  authDomain: "sssh-keke.firebaseapp.com",
  projectId: "sssh-keke",
  storageBucket: "sssh-keke.firebasestorage.app",
  messagingSenderId: "756399231955",
  appId: "1:756399231955:web:b5b5479e4660688926d526"
};

// 管理員後台預設密碼（你可自行修改引號內的密碼）
const ADMIN_PASSCODE = 'sssh2026';

// 課程簡介字數上限
const DESCRIPTION_MAX_LENGTH = 150;

// 自動偵測環境並初始化 Firebase
const hasEnvConfig = typeof __firebase_config !== 'undefined' && __firebase_config;
const hasManualConfig = Boolean(MANUAL_FIREBASE_CONFIG.apiKey && MANUAL_FIREBASE_CONFIG.projectId);
const firebaseConfig = hasEnvConfig
  ? JSON.parse(__firebase_config)
  : hasManualConfig
  ? MANUAL_FIREBASE_CONFIG
  : null;

const app = firebaseConfig ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'keke-sssh-prod';

const DEFAULT_SEMESTERS = ['115-2', '115-1', '114-2', '114-1', '113-2', '113-1'];

const INITIAL_COURSES = [];

const FILTER_TABS = [
  '全部課程',
  '多元選修',
  '加深加廣',
  '部定必修',
  '校訂必修',
  '原班選修',
  '高一',
  '高二',
  '高三'
];

const COURSE_CATEGORIES = ['多元選修', '加深加廣', '部定必修', '校訂必修', '原班選修'];

const SUBJECT_DOMAINS = ['國文', '英文', '數學', '社會', '自然', '資訊', '藝能', '其他'];

const GRADE_ORDER = { '高一': 1, '高二': 2, '高三': 3 };

const DEFAULT_PLACEHOLDER_DESC = '松山高中選修課程，歡迎修過課的學長姐補充上課方式與心得！';

export default function App() {
  // 連線與資料庫狀態
  const [user, setUser] = useState(null);
  const [courses, setCourses] = useState([]);
  const [trashItems, setTrashItems] = useState([]); // 管理員回收桶（暫存刪除的課程或心得）
  const [semesters, setSemesters] = useState(DEFAULT_SEMESTERS);
  const [bugReports, setBugReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const isCloudConnected = Boolean(db && user);

  // 介面導航與篩選狀態
  const [selectedCourseKey, setSelectedCourseKey] = useState(null);
  const [selectedGradeTab, setSelectedGradeTab] = useState(null); // 第一排：開課年級按鈕（高一/高二/高三）
  const [selectedCategoryTab, setSelectedCategoryTab] = useState(null); // 第二排：課程類別按鈕
  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState(null); // 第三排：授課老師分頁

  const [searchQuery, setSearchQuery] = useState('');
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false); // 快速搜尋 ▾ 展開狀態
  const [selectedSubjectDomain, setSelectedSubjectDomain] = useState(null); // 快速搜尋選中的學科領域
  const [activeFilter, setActiveFilter] = useState('全部課程');

  // 管理員後台狀態
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [adminInputPassword, setAdminInputPassword] = useState('');
  const [isSemesterModalOpen, setIsSemesterModalOpen] = useState(false);
  const [newSemesterInput, setNewSemesterInput] = useState('');
  const [isReportsAdminOpen, setIsReportsAdminOpen] = useState(false);
  const [isTrashModalOpen, setIsTrashModalOpen] = useState(false); // 管理員回收桶視窗

  // 彈窗狀態
  const [isContributeOpen, setIsContributeOpen] = useState(false);
  const [isCourseLockedInReview, setIsCourseLockedInReview] = useState(false);
  const [isAddCourseOpen, setIsAddCourseOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Toast 提示訊息
  const [toast, setToast] = useState(null);

  // 表單狀態：新增修課心得
  const [reviewForm, setReviewForm] = useState({
    courseId: '',
    teacherChoice: '',
    customTeacher: '',
    semester: '115-2',
    grade: '高二',
    author: '',
    comment: ''
  });

  // 表單狀態：新增一門新課程
  const [courseForm, setCourseForm] = useState({
    name: '',
    teachersText: '',
    category: '多元選修',
    subject: '其他',
    grade: '高二',
    group: '不限班群',
    teachingStyleText: '分組報告, 無筆試',
    description: ''
  });

  // 表單狀態：後台編輯現有課程
  const [editForm, setEditForm] = useState({
    id: '',
    name: '',
    teachersText: '',
    category: '多元選修',
    subject: '其他',
    grade: '高二',
    group: '不限班群',
    teachingStyleText: '',
    description: ''
  });

  // 表單狀態：錯誤回報與建議
  const [reportForm, setReportForm] = useState({
    category: '課程資訊有誤',
    relatedCourse: '',
    description: '',
    contact: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // 工具函式：標準化課程名稱（去除前後空白與多餘空格）
  const normalizeCourseName = (name) => (name || '').trim().replace(/\s+/g, ' ');

  // 工具函式：取得課程的老師陣列
  const getCourseTeachers = (course) => {
    if (!course) return [];
    if (Array.isArray(course.teachers) && course.teachers.length > 0) {
      return course.teachers;
    }
    if (course.teacher && course.teacher.trim() && course.teacher !== '依學校選課公告為準') {
      return [course.teacher.trim()];
    }
    return [];
  };

  // 1. 背景自動匿名連線與即時同步課程清單、學期設定、錯誤回報、回收桶
  useEffect(() => {
    if (!auth || !db) {
      try {
        const savedLocal = localStorage.getItem('keke_sssh_local_courses');
        if (savedLocal) setCourses(JSON.parse(savedLocal));
        const savedTrash = localStorage.getItem('keke_sssh_local_trash');
        if (savedTrash) setTrashItems(JSON.parse(savedTrash));
        const savedSemesters = localStorage.getItem('keke_sssh_local_semesters');
        if (savedSemesters) setSemesters(JSON.parse(savedSemesters));
        const savedReports = localStorage.getItem('keke_sssh_local_reports');
        if (savedReports) setBugReports(JSON.parse(savedReports));
      } catch {
        setCourses(INITIAL_COURSES);
      }
      setIsLoading(false);
      return;
    }

    let unsubscribeCourses = null;
    let unsubscribeTrash = null;
    let unsubscribeSettings = null;
    let unsubscribeReports = null;

    const initApp = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('背景連線失敗:', err);
        setIsLoading(false);
      }
    };

    initApp();

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (!currentUser) return;
      setUser(currentUser);

      const coursesCol = collection(db, 'artifacts', appId, 'public', 'data', 'courses');
      unsubscribeCourses = onSnapshot(
        coursesCol,
        (snapshot) => {
          const loadedCourses = snapshot.docs.map((d) => ({
            id: d.id,
            ...d.data()
          }));
          loadedCourses.sort((a, b) => (b.reviews?.length || 0) - (a.reviews?.length || 0));
          setCourses(loadedCourses);
          setIsLoading(false);
        },
        (error) => {
          console.error('讀取課程失敗:', error);
          setIsLoading(false);
        }
      );

      const settingsDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'general');
      unsubscribeSettings = onSnapshot(
        settingsDocRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            if (Array.isArray(data.semesters) && data.semesters.length > 0) {
              setSemesters(data.semesters);
            }
          }
        },
        (error) => {
          console.error('讀取學期設定失敗:', error);
        }
      );

      const reportsCol = collection(db, 'artifacts', appId, 'public', 'data', 'bug_reports');
      unsubscribeReports = onSnapshot(
        reportsCol,
        (snapshot) => {
          const loadedReports = snapshot.docs.map((d) => ({
            id: d.id,
            ...d.data()
          }));
          loadedReports.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          setBugReports(loadedReports);
        },
        (error) => {
          console.error('讀取錯誤回報失敗:', error);
        }
      );

      const trashCol = collection(db, 'artifacts', appId, 'public', 'data', 'trash_bin');
      unsubscribeTrash = onSnapshot(
        trashCol,
        (snapshot) => {
          const loadedTrash = snapshot.docs.map((d) => ({
            id: d.id,
            ...d.data()
          }));
          loadedTrash.sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
          setTrashItems(loadedTrash);
        },
        (error) => {
          console.error('讀取回收桶失敗:', error);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeCourses) unsubscribeCourses();
      if (unsubscribeTrash) unsubscribeTrash();
      if (unsubscribeSettings) unsubscribeSettings();
      if (unsubscribeReports) unsubscribeReports();
    };
  }, []);

  const updateLocalCourses = (updater) => {
    setCourses((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('keke_sssh_local_courses', JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const updateLocalReports = (updater) => {
    setBugReports((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('keke_sssh_local_reports', JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const updateLocalTrash = (updater) => {
    setTrashItems((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('keke_sssh_local_trash', JSON.stringify(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  // 偵測資料庫中是否有「課名＋類別＋年級皆相同」的重複課程群組
  const duplicateCourseGroups = useMemo(() => {
    const map = new Map();
    courses.forEach((c) => {
      const exactKey = `${normalizeCourseName(c.name)}__${c.category || ''}__${c.grade || ''}`;
      if (!map.has(exactKey)) map.set(exactKey, []);
      map.get(exactKey).push(c);
    });
    return Array.from(map.values()).filter((list) => list.length > 1);
  }, [courses]);

  // 管理員一鍵無損合併「課名＋類別＋年級完全相同」的重複課程（新簡介空一行附加在後，不刪舊文）
  const handleMergeAllDuplicates = async () => {
    if (duplicateCourseGroups.length === 0) return;
    setIsSubmitting(true);

    try {
      for (const group of duplicateCourseGroups) {
        group.sort((a, b) => (b.reviews?.length || 0) - (a.reviews?.length || 0));
        const primary = group[0];
        const others = group.slice(1);

        const mergedTeachers = Array.from(
          new Set(group.flatMap((item) => getCourseTeachers(item)))
        );
        const mergedTags = Array.from(
          new Set(group.flatMap((item) => item.teachingStyle || []))
        );
        const mergedReviews = group.flatMap((item) => item.reviews || []);

        const descPieces = [];
        group.forEach((item) => {
          const d = (item.description || '').trim();
          if (d && d !== DEFAULT_PLACEHOLDER_DESC && !descPieces.includes(d)) {
            descPieces.push(d);
          }
        });
        const mergedDescription =
          descPieces.length > 0 ? descPieces.join('\n\n') : primary.description || DEFAULT_PLACEHOLDER_DESC;

        const mergedSubject =
          group.find((item) => item.subject && item.subject !== '其他')?.subject ||
          primary.subject ||
          '其他';

        if (!isCloudConnected) {
          const otherIds = new Set(others.map((o) => o.id));
          updateLocalCourses((prev) =>
            prev
              .filter((c) => !otherIds.has(c.id))
              .map((c) =>
                c.id === primary.id
                  ? {
                      ...c,
                      subject: mergedSubject,
                      teachers: mergedTeachers,
                      teachingStyle: mergedTags.length > 0 ? mergedTags : ['依課堂公告'],
                      description: mergedDescription,
                      reviews: mergedReviews
                    }
                  : c
              )
          );
        } else {
          await updateDoc(
            doc(db, 'artifacts', appId, 'public', 'data', 'courses', primary.id),
            {
              subject: mergedSubject,
              teachers: mergedTeachers,
              teachingStyle: mergedTags.length > 0 ? mergedTags : ['依課堂公告'],
              description: mergedDescription,
              reviews: mergedReviews
            }
          );
          for (const dup of others) {
            await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'courses', dup.id));
          }
        }
      }

      showToast(
        `已成功合併 ${duplicateCourseGroups.length} 組完全重複的課程，簡介皆空一行保留於後方！`,
        'success'
      );
    } catch (err) {
      console.error('合併重複課程失敗:', err);
      showToast('合併時發生錯誤，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 依「標準化課程名稱」將同名課程聚合成一張首頁卡片，內頁可依年級/類別/老師分流
  const groupedCourses = useMemo(() => {
    const map = new Map();

    courses.forEach((course) => {
      const key = normalizeCourseName(course.name);
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: course.name.trim(),
          variants: []
        });
      }
      map.get(key).variants.push(course);
    });

    const result = Array.from(map.values()).map((group) => {
      group.variants.sort((a, b) => (GRADE_ORDER[a.grade] || 99) - (GRADE_ORDER[b.grade] || 99));

      const categories = Array.from(new Set(group.variants.map((v) => v.category).filter(Boolean)));
      const subjects = Array.from(new Set(group.variants.map((v) => v.subject).filter(Boolean)));
      const grades = Array.from(new Set(group.variants.map((v) => v.grade).filter(Boolean)));
      const groups = Array.from(new Set(group.variants.map((v) => v.group).filter(Boolean)));
      const allTeachers = Array.from(
        new Set(group.variants.flatMap((v) => getCourseTeachers(v)))
      );
      const allTags = Array.from(
        new Set(group.variants.flatMap((v) => v.teachingStyle || []))
      );
      const allReviews = group.variants.flatMap((v) =>
        (v.reviews || []).map((r) => ({
          ...r,
          _variantId: v.id,
          _variantGrade: v.grade,
          _variantCategory: v.category
        }))
      );

      const bestDescription =
        group.variants.find(
          (v) => v.description && v.description !== DEFAULT_PLACEHOLDER_DESC
        )?.description ||
        group.variants[0]?.description ||
        '';

      return {
        ...group,
        categories,
        subjects,
        grades,
        groups,
        allTeachers,
        allTags,
        allReviews,
        bestDescription
      };
    });

    result.sort((a, b) => b.allReviews.length - a.allReviews.length);
    return result;
  }, [courses]);

  // 首頁搜尋、學科領域快篩與分類篩選
  const filteredGroupedCourses = useMemo(() => {
    return groupedCourses.filter((group) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        group.name.toLowerCase().includes(q) ||
        group.allTeachers.some((t) => t.toLowerCase().includes(q)) ||
        group.subjects.some((s) => s.toLowerCase().includes(q)) ||
        group.allTags.some((tag) => tag.toLowerCase().includes(q)) ||
        group.variants.some((v) => v.description && v.description.toLowerCase().includes(q));

      const matchesSubject =
        !selectedSubjectDomain ||
        group.subjects.includes(selectedSubjectDomain) ||
        (selectedSubjectDomain === '其他' && group.subjects.length === 0);

      const matchesTab =
        activeFilter === '全部課程' ||
        group.categories.includes(activeFilter) ||
        group.grades.includes(activeFilter);

      return matchesSearch && matchesSubject && matchesTab;
    });
  }, [groupedCourses, searchQuery, selectedSubjectDomain, activeFilter]);

  // 當前點進去的課程群組
  const activeCourseGroup = useMemo(() => {
    if (!selectedCourseKey) return null;
    return groupedCourses.find((g) => g.key === selectedCourseKey) || null;
  }, [groupedCourses, selectedCourseKey]);

  // 第一排可用的開課年級（高一/高二/高三，捨棄全部總覽）
  const availableGradesInGroup = useMemo(() => {
    if (!activeCourseGroup) return [];
    return activeCourseGroup.grades;
  }, [activeCourseGroup]);

  // 當進入某門課程時，自動選中第一個開課年級
  useEffect(() => {
    if (availableGradesInGroup.length > 0) {
      setSelectedGradeTab((prev) =>
        prev && availableGradesInGroup.includes(prev) ? prev : availableGradesInGroup[0]
      );
    } else {
      setSelectedGradeTab(null);
    }
  }, [availableGradesInGroup]);

  // 第二排在目前年級下可用的課程類別（多元選修/加深加廣/部定必修/校訂必修/原班選修，捨棄全部總覽）
  const availableCategoriesInGrade = useMemo(() => {
    if (!activeCourseGroup || !selectedGradeTab) return [];
    const matching = activeCourseGroup.variants.filter((v) => v.grade === selectedGradeTab);
    const cats = Array.from(new Set(matching.map((v) => v.category).filter(Boolean)));
    cats.sort((a, b) => COURSE_CATEGORIES.indexOf(a) - COURSE_CATEGORIES.indexOf(b));
    return cats;
  }, [activeCourseGroup, selectedGradeTab]);

  // 當選定開課年級後，自動選中第一個課程類別
  useEffect(() => {
    if (availableCategoriesInGrade.length > 0) {
      setSelectedCategoryTab((prev) =>
        prev && availableCategoriesInGrade.includes(prev) ? prev : availableCategoriesInGrade[0]
      );
    } else {
      setSelectedCategoryTab(null);
    }
  }, [availableCategoriesInGrade]);

  // 當前精準鎖定的單一課程版本（年級 + 類別）
  const currentVariant = useMemo(() => {
    if (!activeCourseGroup) return null;
    return (
      activeCourseGroup.variants.find(
        (v) => v.grade === selectedGradeTab && v.category === selectedCategoryTab
      ) ||
      activeCourseGroup.variants[0] ||
      null
    );
  }, [activeCourseGroup, selectedGradeTab, selectedCategoryTab]);

  // 第三排可用的授課老師清單（直接列出具體老師分頁）
  const availableTeachersInView = useMemo(() => {
    if (!currentVariant) return [];
    const teacherSet = new Set();

    getCourseTeachers(currentVariant).forEach((t) => teacherSet.add(t));
    (currentVariant.reviews || []).forEach((r) => {
      if (r.teacher && r.teacher !== '未指定老師') {
        teacherSet.add(r.teacher);
      }
    });

    return Array.from(teacherSet);
  }, [currentVariant]);

  // 當課程、年級或類別改變時，自動將第三排老師分頁選中第一位老師（若無老師則為 null）
  useEffect(() => {
    if (availableTeachersInView.length > 0) {
      setSelectedTeacherFilter((prev) =>
        prev && availableTeachersInView.includes(prev) ? prev : availableTeachersInView[0]
      );
    } else {
      setSelectedTeacherFilter(null);
    }
  }, [availableTeachersInView]);

  // 課程內頁：經過三層按鈕（年級 -> 類別 -> 具體老師）篩選後的心得列表
  const filteredReviews = useMemo(() => {
    if (!activeCourseGroup || !currentVariant) return [];
    let list = activeCourseGroup.allReviews.filter((r) => r._variantId === currentVariant.id);

    if (selectedTeacherFilter) {
      list = list.filter(
        (r) =>
          r.teacher === selectedTeacherFilter ||
          (availableTeachersInView.length === 1 && (!r.teacher || r.teacher === '未指定老師'))
      );
    }

    return list;
  }, [activeCourseGroup, currentVariant, selectedTeacherFilter, availableTeachersInView]);

  // 開啟「分享心得」彈窗
  const openContributeModal = (preselectedCourseId = null, lockCourse = false) => {
    let targetId = preselectedCourseId;

    if (!targetId && currentVariant) {
      targetId = currentVariant.id;
    }
    if (!targetId) {
      targetId = courses[0] ? courses[0].id : '';
    }

    const targetCourse = courses.find((c) => c.id === targetId);
    const teachers = targetCourse ? getCourseTeachers(targetCourse) : [];

    let defaultTeacher = teachers.length > 0 ? teachers[0] : '未指定 / 忘記老師';
    if (selectedTeacherFilter && teachers.includes(selectedTeacherFilter)) {
      defaultTeacher = selectedTeacherFilter;
    }

    setIsCourseLockedInReview(Boolean(lockCourse && targetId));
    setReviewForm({
      courseId: targetId,
      teacherChoice: defaultTeacher,
      customTeacher: '',
      semester: semesters[0] || '115-2',
      grade: targetCourse?.grade || '高二',
      author: '',
      comment: ''
    });
    setIsContributeOpen(true);
  };

  // 切換心得表單中的課程時（僅首頁未鎖定狀態可切換）
  const handleReviewCourseChange = (newCourseId) => {
    const targetCourse = courses.find((c) => c.id === newCourseId);
    const teachers = targetCourse ? getCourseTeachers(targetCourse) : [];
    setReviewForm((prev) => ({
      ...prev,
      courseId: newCourseId,
      teacherChoice: teachers.length > 0 ? teachers[0] : '未指定 / 忘記老師',
      customTeacher: '',
      grade: targetCourse?.grade || prev.grade
    }));
  };

  // 管理員：新增或刪除學期選項
  const saveSemestersToCloud = async (updatedList) => {
    setSemesters(updatedList);
    if (!isCloudConnected) {
      try {
        localStorage.setItem('keke_sssh_local_semesters', JSON.stringify(updatedList));
      } catch (e) {
        console.error(e);
      }
      return;
    }

    try {
      const settingsDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'general');
      await setDoc(settingsDocRef, { semesters: updatedList }, { merge: true });
    } catch (err) {
      console.error('儲存學期設定失敗:', err);
      showToast('儲存學期設定失敗，請稍後再試！', 'warning');
    }
  };

  const handleAddSemester = async (e) => {
    e.preventDefault();
    const cleaned = newSemesterInput.trim();
    if (!cleaned) return;
    if (semesters.includes(cleaned)) {
      showToast('這個學期已經在選單中囉！', 'warning');
      return;
    }
    const updated = [cleaned, ...semesters];
    await saveSemestersToCloud(updated);
    setNewSemesterInput('');
    showToast(`已新增「${cleaned} 學期」選項！`, 'success');
  };

  const handleRemoveSemester = async (semToRemove) => {
    if (semesters.length <= 1) {
      showToast('至少需要保留一個學期選項喔！', 'warning');
      return;
    }
    const updated = semesters.filter((s) => s !== semToRemove);
    await saveSemestersToCloud(updated);
    showToast(`已移除「${semToRemove} 學期」`, 'success');
  };

  // 送出修課心得
  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!reviewForm.courseId || !reviewForm.comment.trim()) {
      showToast('請選擇課程並填寫修課心得內容喔！', 'warning');
      return;
    }

    setIsSubmitting(true);
    const targetCourse = courses.find((c) => c.id === reviewForm.courseId);
    if (!targetCourse) {
      setIsSubmitting(false);
      return;
    }

    let finalTeacher = '未指定老師';
    if (reviewForm.teacherChoice === '__custom__') {
      const raw = reviewForm.customTeacher.trim();
      if (raw) {
        finalTeacher = raw.includes('老師') ? raw : `${raw} 老師`;
      }
    } else if (reviewForm.teacherChoice && reviewForm.teacherChoice !== '未指定 / 忘記老師') {
      finalTeacher = reviewForm.teacherChoice;
    }

    const newReview = {
      id: `r_${Date.now()}`,
      teacher: finalTeacher,
      semester: reviewForm.semester,
      grade: reviewForm.grade,
      author: reviewForm.author.trim() || '熱心松高同學',
      isSeniorBadge: false,
      comment: reviewForm.comment.trim()
    };

    const existingTeachers = getCourseTeachers(targetCourse);
    const updatedTeachers =
      finalTeacher !== '未指定老師' && !existingTeachers.includes(finalTeacher)
        ? [...existingTeachers, finalTeacher]
        : existingTeachers;

    const updatedReviews = [newReview, ...(targetCourse.reviews || [])];

    if (!isCloudConnected) {
      updateLocalCourses((prev) =>
        prev.map((c) =>
          c.id === targetCourse.id
            ? { ...c, teachers: updatedTeachers, reviews: updatedReviews }
            : c
        )
      );
      setIsSubmitting(false);
      setIsContributeOpen(false);
      if (finalTeacher !== '未指定老師') setSelectedTeacherFilter(finalTeacher);
      showToast('感謝分享！你的修課心得已發佈（單機暫存模式）🎉', 'success');
      return;
    }

    try {
      const courseRef = doc(db, 'artifacts', appId, 'public', 'data', 'courses', targetCourse.id);
      await updateDoc(courseRef, {
        teachers: updatedTeachers,
        reviews: updatedReviews
      });

      setIsContributeOpen(false);
      if (finalTeacher !== '未指定老師') setSelectedTeacherFilter(finalTeacher);
      showToast('感謝分享！你的修課心得已成功發佈到全校資料庫 🎉', 'success');
    } catch (err) {
      console.error('送出心得失敗:', err);
      showToast('送出時發生一點小問題，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 新增課程（若課名＋類別＋年級相同則無損合併：新簡介空一行加在後面，不刪除舊內容）
  const handleAddCourse = async (e) => {
    e.preventDefault();
    const trimmedName = courseForm.name.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      showToast('請填寫課程名稱！', 'warning');
      return;
    }

    const trimmedNewDesc = courseForm.description.trim().slice(0, DESCRIPTION_MAX_LENGTH);
    const normName = normalizeCourseName(trimmedName);

    setIsSubmitting(true);
    const tagsArray = courseForm.teachingStyleText
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const teachersArray = courseForm.teachersText
      .split(/[,，、/]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.includes('老師') ? t : `${t} 老師`));

    // 檢查是否已有「課程名稱 + 課程類別 + 開課年級」完全相同的課程
    const exactMatchCourse = courses.find(
      (c) =>
        normalizeCourseName(c.name) === normName &&
        c.category === courseForm.category &&
        c.grade === courseForm.grade
    );

    if (exactMatchCourse) {
      const mergedTeachers = Array.from(
        new Set([...getCourseTeachers(exactMatchCourse), ...teachersArray])
      );
      const mergedTags = Array.from(
        new Set([...(exactMatchCourse.teachingStyle || []), ...tagsArray])
      );

      const existingDesc = (exactMatchCourse.description || '').trim();
      let updatedDescription = existingDesc;

      if (trimmedNewDesc) {
        if (!existingDesc || existingDesc === DEFAULT_PLACEHOLDER_DESC) {
          updatedDescription = trimmedNewDesc;
        } else if (!existingDesc.includes(trimmedNewDesc)) {
          updatedDescription = `${existingDesc}\n\n${trimmedNewDesc}`;
        }
      }

      const updatedSubject =
        courseForm.subject && courseForm.subject !== '其他'
          ? courseForm.subject
          : exactMatchCourse.subject || courseForm.subject || '其他';

      if (!isCloudConnected) {
        updateLocalCourses((prev) =>
          prev.map((c) =>
            c.id === exactMatchCourse.id
              ? {
                  ...c,
                  subject: updatedSubject,
                  teachers: mergedTeachers,
                  teachingStyle: mergedTags,
                  description: updatedDescription
                }
              : c
          )
        );
      } else {
        try {
          const courseRef = doc(
            db,
            'artifacts',
            appId,
            'public',
            'data',
            'courses',
            exactMatchCourse.id
          );
          await updateDoc(courseRef, {
            subject: updatedSubject,
            teachers: mergedTeachers,
            teachingStyle: mergedTags,
            description: updatedDescription
          });
        } catch (err) {
          console.error('合併課程失敗:', err);
          setIsSubmitting(false);
          showToast('合併課程資料時發生錯誤，請稍後再試！', 'warning');
          return;
        }
      }

      setIsSubmitting(false);
      setIsAddCourseOpen(false);
      setSelectedCourseKey(normName);
      setSelectedGradeTab(exactMatchCourse.grade);
      setSelectedCategoryTab(exactMatchCourse.category);
      if (teachersArray.length > 0) {
        setSelectedTeacherFilter(teachersArray[0]);
      }
      setCourseForm({
        name: '',
        teachersText: '',
        category: '多元選修',
        subject: '其他',
        grade: '高二',
        group: '不限班群',
        teachingStyleText: '分組報告, 無筆試',
        description: ''
      });
      showToast(
        `已合併至既有的「${exactMatchCourse.grade}・${exactMatchCourse.name}」，新內容已空一行附在後方供後台整理！`,
        'success'
      );
      return;
    }

    // 若沒有完全重複，建立新課程文件
    const newCourseData = {
      name: trimmedName,
      teachers: teachersArray,
      category: courseForm.category,
      subject: courseForm.subject || '其他',
      grade: courseForm.grade,
      group: courseForm.group,
      teachingStyle: tagsArray.length > 0 ? tagsArray : ['依課堂公告'],
      description: trimmedNewDesc || DEFAULT_PLACEHOLDER_DESC,
      reviews: []
    };

    const hasSameNameDifferentVariant = courses.some((c) => normalizeCourseName(c.name) === normName);

    if (!isCloudConnected) {
      const localCourse = { id: `c_${Date.now()}`, ...newCourseData };
      updateLocalCourses((prev) => [localCourse, ...prev]);
      setIsSubmitting(false);
      setIsAddCourseOpen(false);
      setSelectedCourseKey(normName);
      setSelectedGradeTab(newCourseData.grade);
      setSelectedCategoryTab(newCourseData.category);
      setCourseForm({
        name: '',
        teachersText: '',
        category: '多元選修',
        subject: '其他',
        grade: '高二',
        group: '不限班群',
        teachingStyleText: '分組報告, 無筆試',
        description: ''
      });
      showToast(
        hasSameNameDifferentVariant
          ? `已新增「${newCourseData.grade}・${newCourseData.name}」分頁！`
          : `已建立新課程「${newCourseData.name}」（單機暫存模式）！`,
        'success'
      );
      return;
    }

    try {
      const coursesCol = collection(db, 'artifacts', appId, 'public', 'data', 'courses');
      await addDoc(coursesCol, newCourseData);
      setIsAddCourseOpen(false);
      setSelectedCourseKey(normName);
      setSelectedGradeTab(newCourseData.grade);
      setSelectedCategoryTab(newCourseData.category);
      setCourseForm({
        name: '',
        teachersText: '',
        category: '多元選修',
        subject: '其他',
        grade: '高二',
        group: '不限班群',
        teachingStyleText: '分組報告, 無筆試',
        description: ''
      });
      showToast(
        hasSameNameDifferentVariant
          ? `已新增「${newCourseData.grade}・${newCourseData.name}」分頁，點進課程即可自由切換！`
          : `已為松高資料庫建立新課程「${newCourseData.name}」！`,
        'success'
      );
    } catch (err) {
      console.error('新增課程失敗:', err);
      showToast('新增課程失敗，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 管理員：開啟編輯課程視窗
  const openEditCourseModal = (course, e) => {
    if (e) e.stopPropagation();
    const teachersList = getCourseTeachers(course);
    setEditForm({
      id: course.id,
      name: course.name,
      teachersText: teachersList.join(', '),
      category: course.category || '多元選修',
      subject: course.subject || '其他',
      grade: course.grade || '高二',
      group: course.group || '不限班群',
      teachingStyleText: (course.teachingStyle || []).join(', '),
      description: course.description || ''
    });
    setEditingCourse(course);
  };

  // 管理員：儲存課程編輯（簡介同樣限制 150 字上限）
  const handleSaveCourseEdit = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim()) {
      showToast('課程名稱不可為空！', 'warning');
      return;
    }

    setIsSubmitting(true);
    const tagsArray = editForm.teachingStyleText
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const teachersArray = editForm.teachersText
      .split(/[,，、/]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.includes('老師') ? t : `${t} 老師`));

    const updatedFields = {
      name: editForm.name.trim().replace(/\s+/g, ' '),
      teachers: teachersArray,
      category: editForm.category,
      subject: editForm.subject || '其他',
      grade: editForm.grade,
      group: editForm.group,
      teachingStyle: tagsArray.length > 0 ? tagsArray : ['依課堂公告'],
      description: editForm.description.trim().slice(0, DESCRIPTION_MAX_LENGTH)
    };

    if (!isCloudConnected) {
      updateLocalCourses((prev) =>
        prev.map((c) => (c.id === editForm.id ? { ...c, ...updatedFields } : c))
      );
      setIsSubmitting(false);
      setEditingCourse(null);
      setSelectedCourseKey(normalizeCourseName(updatedFields.name));
      setSelectedGradeTab(updatedFields.grade);
      setSelectedCategoryTab(updatedFields.category);
      showToast('課程資料已更新！', 'success');
      return;
    }

    try {
      const courseRef = doc(db, 'artifacts', appId, 'public', 'data', 'courses', editForm.id);
      await updateDoc(courseRef, updatedFields);
      setEditingCourse(null);
      setSelectedCourseKey(normalizeCourseName(updatedFields.name));
      setSelectedGradeTab(updatedFields.grade);
      setSelectedCategoryTab(updatedFields.category);
      showToast('全校雲端課程資料已更新！', 'success');
    } catch (err) {
      console.error('更新課程失敗:', err);
      showToast('更新失敗，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 管理員：刪除單筆課程版本（防手殘：先移入「回收桶」暫存，可隨時還原！）
  const handleDeleteCourse = async (courseId, courseLabel, e) => {
    if (e) e.stopPropagation();
    const targetCourse = courses.find((c) => c.id === courseId);
    if (!targetCourse) return;

    const trashEntry = {
      type: 'course',
      title: `${targetCourse.grade}・${targetCourse.category}｜${targetCourse.name}`,
      courseData: targetCourse,
      deletedAt: Date.now()
    };

    if (!isCloudConnected) {
      updateLocalTrash((prev) => [{ id: `tr_${Date.now()}`, ...trashEntry }, ...prev]);
      updateLocalCourses((prev) => prev.filter((c) => c.id !== courseId));
      showToast(`已將「${courseLabel}」移至後台回收桶（可隨時還原）`, 'success');
      return;
    }

    try {
      const trashCol = collection(db, 'artifacts', appId, 'public', 'data', 'trash_bin');
      await addDoc(trashCol, trashEntry);
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'courses', courseId));
      showToast(`已將「${courseLabel}」移至後台回收桶（可隨時還原）`, 'success');
    } catch (err) {
      console.error('移至回收桶失敗:', err);
      showToast('刪除失敗，請稍後再試！', 'warning');
    }
  };

  // 管理員：刪除單則不當心得（防手殘：同樣先移入「回收桶」暫存！）
  const handleDeleteReview = async (courseId, reviewId) => {
    const targetCourse = courses.find((c) => c.id === courseId);
    if (!targetCourse) return;

    const targetReview = (targetCourse.reviews || []).find((r) => r.id === reviewId);
    if (!targetReview) return;

    const remainingReviews = (targetCourse.reviews || []).filter((r) => r.id !== reviewId);
    const trashEntry = {
      type: 'review',
      title: `${targetCourse.name}（${targetReview.semester}・${targetReview.author}）`,
      targetCourseId: targetCourse.id,
      targetCourseSnapshot: {
        name: targetCourse.name,
        teachers: targetCourse.teachers || [],
        category: targetCourse.category || '多元選修',
        subject: targetCourse.subject || '其他',
        grade: targetCourse.grade || '高二',
        group: targetCourse.group || '不限班群',
        teachingStyle: targetCourse.teachingStyle || ['依課堂公告'],
        description: targetCourse.description || DEFAULT_PLACEHOLDER_DESC
      },
      reviewData: targetReview,
      deletedAt: Date.now()
    };

    if (!isCloudConnected) {
      updateLocalTrash((prev) => [{ id: `tr_${Date.now()}`, ...trashEntry }, ...prev]);
      updateLocalCourses((prev) =>
        prev.map((c) => (c.id === courseId ? { ...c, reviews: remainingReviews } : c))
      );
      showToast('已將該則心得移至後台回收桶（可隨時還原）', 'success');
      return;
    }

    try {
      const trashCol = collection(db, 'artifacts', appId, 'public', 'data', 'trash_bin');
      await addDoc(trashCol, trashEntry);
      const courseRef = doc(db, 'artifacts', appId, 'public', 'data', 'courses', courseId);
      await updateDoc(courseRef, { reviews: remainingReviews });
      showToast('已將該則心得移至後台回收桶（可隨時還原）', 'success');
    } catch (err) {
      console.error('刪除心得失敗:', err);
      showToast('刪除失敗，請稍後再試！', 'warning');
    }
  };

  // 管理員：從回收桶一鍵還原課程或心得
  const handleRestoreTrashItem = async (trashItem) => {
    setIsSubmitting(true);
    try {
      if (trashItem.type === 'course' && trashItem.courseData) {
        const { id: oldId, ...restCourseData } = trashItem.courseData;
        if (!isCloudConnected) {
          updateLocalCourses((prev) => [{ id: oldId || `c_${Date.now()}`, ...restCourseData }, ...prev]);
          updateLocalTrash((prev) => prev.filter((t) => t.id !== trashItem.id));
        } else {
          const coursesCol = collection(db, 'artifacts', appId, 'public', 'data', 'courses');
          await addDoc(coursesCol, restCourseData);
          await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'trash_bin', trashItem.id));
        }
        showToast(`已成功還原課程「${trashItem.title}」！`, 'success');
      } else if (trashItem.type === 'review' && trashItem.reviewData) {
        const existingCourse = courses.find((c) => c.id === trashItem.targetCourseId);
        if (existingCourse) {
          const restoredReviews = [trashItem.reviewData, ...(existingCourse.reviews || [])];
          if (!isCloudConnected) {
            updateLocalCourses((prev) =>
              prev.map((c) => (c.id === existingCourse.id ? { ...c, reviews: restoredReviews } : c))
            );
            updateLocalTrash((prev) => prev.filter((t) => t.id !== trashItem.id));
          } else {
            await updateDoc(
              doc(db, 'artifacts', appId, 'public', 'data', 'courses', existingCourse.id),
              { reviews: restoredReviews }
            );
            await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'trash_bin', trashItem.id));
          }
        } else {
          const fallbackCourse = {
            ...(trashItem.targetCourseSnapshot || {
              name: '已還原課程',
              teachers: [],
              category: '多元選修',
              subject: '其他',
              grade: '高二',
              group: '不限班群',
              teachingStyle: ['依課堂公告'],
              description: DEFAULT_PLACEHOLDER_DESC
            }),
            reviews: [trashItem.reviewData]
          };
          if (!isCloudConnected) {
            updateLocalCourses((prev) => [{ id: `c_${Date.now()}`, ...fallbackCourse }, ...prev]);
            updateLocalTrash((prev) => prev.filter((t) => t.id !== trashItem.id));
          } else {
            const coursesCol = collection(db, 'artifacts', appId, 'public', 'data', 'courses');
            await addDoc(coursesCol, fallbackCourse);
            await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'trash_bin', trashItem.id));
          }
        }
        showToast(`已成功還原修課心得「${trashItem.title}」！`, 'success');
      }
    } catch (err) {
      console.error('還原失敗:', err);
      showToast('還原時發生錯誤，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 管理員：從回收桶永久刪除
  const handlePermanentDeleteTrash = async (trashId) => {
    if (!isCloudConnected) {
      updateLocalTrash((prev) => prev.filter((t) => t.id !== trashId));
      showToast('已從回收桶永久刪除', 'success');
      return;
    }

    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'trash_bin', trashId));
      showToast('已從雲端回收桶永久刪除', 'success');
    } catch (err) {
      console.error('永久刪除失敗:', err);
      showToast('永久刪除失敗，請稍後再試！', 'warning');
    }
  };

  // 送出錯誤回報
  const handleAddBugReport = async (e) => {
    e.preventDefault();
    if (!reportForm.description.trim()) {
      showToast('請填寫問題或建議說明喔！', 'warning');
      return;
    }

    setIsSubmitting(true);
    const newReport = {
      category: reportForm.category,
      relatedCourse: reportForm.relatedCourse.trim(),
      description: reportForm.description.trim(),
      contact: reportForm.contact.trim() || '匿名同學',
      resolved: false,
      createdAt: Date.now()
    };

    if (!isCloudConnected) {
      updateLocalReports((prev) => [{ id: `rep_${Date.now()}`, ...newReport }, ...prev]);
      setIsSubmitting(false);
      setIsReportModalOpen(false);
      setReportForm({
        category: '課程資訊有誤',
        relatedCourse: '',
        description: '',
        contact: ''
      });
      showToast('感謝你的回報！管理員會在後台收到並改進 🙏', 'success');
      return;
    }

    try {
      const reportsCol = collection(db, 'artifacts', appId, 'public', 'data', 'bug_reports');
      await addDoc(reportsCol, newReport);
      setIsReportModalOpen(false);
      setReportForm({
        category: '課程資訊有誤',
        relatedCourse: '',
        description: '',
        contact: ''
      });
      showToast('感謝你的回報！管理員會在後台收到並改進 🙏', 'success');
    } catch (err) {
      console.error('送出回報失敗:', err);
      showToast('送出回報失敗，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 管理員：標記回報已解決 / 未解決
  const handleToggleReportResolved = async (reportId, currentStatus) => {
    if (!isCloudConnected) {
      updateLocalReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, resolved: !currentStatus } : r))
      );
      return;
    }

    try {
      const reportRef = doc(db, 'artifacts', appId, 'public', 'data', 'bug_reports', reportId);
      await updateDoc(reportRef, { resolved: !currentStatus });
    } catch (err) {
      console.error('更新回報狀態失敗:', err);
    }
  };

  // 管理員：刪除回報紀錄
  const handleDeleteBugReport = async (reportId) => {
    if (!isCloudConnected) {
      updateLocalReports((prev) => prev.filter((r) => r.id !== reportId));
      showToast('已刪除該筆回報紀錄', 'success');
      return;
    }

    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'bug_reports', reportId));
      showToast('已刪除該筆回報紀錄', 'success');
    } catch (err) {
      console.error('刪除回報失敗:', err);
    }
  };

  // 管理員登入驗證
  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (adminInputPassword === ADMIN_PASSCODE) {
      setIsAdmin(true);
      setIsAdminLoginOpen(false);
      setAdminInputPassword('');
      showToast('已進入管理員編輯模式！', 'success');
    } else {
      showToast('管理員密碼錯誤，請再試一次！', 'warning');
    }
  };

  const totalReviewsCount = useMemo(
    () => courses.reduce((sum, c) => sum + (c.reviews?.length || 0), 0),
    [courses]
  );

  const unresolvedReportsCount = useMemo(
    () => bugReports.filter((r) => !r.resolved).length,
    [bugReports]
  );

  // 課程詳情頁上方要展示的資料（精準對應當前選中的年級與類別版本）
  const activeDisplayInfo = useMemo(() => {
    if (!activeCourseGroup) return null;
    const target = currentVariant || activeCourseGroup.variants[0];
    if (!target) return null;
    return {
      categories: [target.category],
      subject: target.subject || '其他',
      grades: [target.grade],
      groups: [target.group],
      teachers: getCourseTeachers(target),
      tags: target.teachingStyle || [],
      description: target.description
    };
  }, [activeCourseGroup, currentVariant]);

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-800 font-sans selection:bg-[#1b4332] selection:text-white flex flex-col">
      {/* 頂部導航列 */}
      <header className="sticky top-0 z-30 bg-[#1b4332] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand Logo */}
          <button
            onClick={() => setSelectedCourseKey(null)}
            className="flex items-center gap-2.5 text-left group focus:outline-none shrink-0"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center group-hover:bg-white/25 transition">
              <GraduationCap className="w-6 h-6 text-[#b7e4c7]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-wide text-white">課課相傳</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#2d6a4f] text-[#d8f3dc] border border-[#52b788]/40">
                  松山高中 SSSH
                </span>
              </div>
              <p className="text-xs text-[#b7e4c7]/90 hidden md:block">
                免註冊・免登入・松高同學專屬選課心得互助網
              </p>
            </div>
          </button>

          {/* 右側操作按鈕區 */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {isAdmin && (
              <>
                {duplicateCourseGroups.length > 0 && (
                  <button
                    onClick={handleMergeAllDuplicates}
                    disabled={isSubmitting}
                    className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white hover:bg-rose-400 transition shadow-sm"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">合併重複 ({duplicateCourseGroups.length})</span>
                  </button>
                )}
                <button
                  onClick={() => setIsReportsAdminOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-200 text-sky-950 hover:bg-white transition shadow-sm relative"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">錯誤回報</span>
                  {unresolvedReportsCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px]">
                      {unresolvedReportsCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setIsSemesterModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-200 text-[#1b4332] hover:bg-white transition shadow-sm"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">學期設定</span>
                </button>
                <button
                  onClick={() => setIsTrashModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-200 text-slate-900 hover:bg-white transition shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">回收桶</span>
                  {trashItems.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-slate-700 text-white text-[10px]">
                      {trashItems.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    setIsAdmin(false);
                    showToast('已退出管理員模式', 'success');
                  }}
                  className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-900 hover:bg-amber-400 transition shadow-sm"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">登出</span>
                </button>
              </>
            )}

            <button
              onClick={() => setIsAddCourseOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white/10 hover:bg-white/20 text-white border border-white/20 transition"
            >
              <FolderPlus className="w-4 h-4 text-[#b7e4c7]" />
              <span>新增課程</span>
            </button>

            <button
              onClick={() => {
                if (selectedCourseKey && activeCourseGroup) {
                  const targetId = currentVariant
                    ? currentVariant.id
                    : activeCourseGroup.variants[0]?.id;
                  openContributeModal(targetId, true);
                } else {
                  openContributeModal(null, false);
                }
              }}
              className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#d8f3dc] text-[#1b4332] hover:bg-white shadow-sm transition transform active:scale-95"
            >
              <PlusCircle className="w-4 h-4" />
              <span>分享心得</span>
            </button>
          </div>
        </div>
      </header>

      {/* 若尚未連接外部 Firebase 時的友善提示條 */}
      {!isLoading && !isCloudConnected && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs sm:text-sm text-amber-800 flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            目前為<strong>本機展示模式</strong>（資料暫存於此瀏覽器）；完成 Firebase 設定後即可全校同步共享！
          </span>
        </div>
      )}

      {/* Toast 通知浮窗 */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-bounce">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border text-sm font-medium ${
              toast.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-[#1b4332] border-[#2d6a4f] text-white'
            }`}
          >
            {toast.type === 'warning' ? (
              <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#95d5b2] shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* 主內容區 */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {selectedCourseKey && activeCourseGroup && activeDisplayInfo ? (
          /* ================= 視圖 B：單一課程詳情（年級 -> 換行類別 -> 授課老師分層按鈕） ================= */
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                onClick={() => setSelectedCourseKey(null)}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#1b4332] hover:text-[#2d6a4f] bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm transition"
              >
                <ArrowLeft className="w-4 h-4" />
                返回所有松高課程列表
              </button>

              {isAdmin && currentVariant && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={(e) => openEditCourseModal(currentVariant, e)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-100 text-amber-900 hover:bg-amber-200 px-3 py-2 rounded-xl border border-amber-300 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    編輯此課程資料
                  </button>
                  <button
                    onClick={(e) =>
                      handleDeleteCourse(
                        currentVariant.id,
                        `${currentVariant.grade}・${currentVariant.name}`,
                        e
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-100 text-rose-800 hover:bg-rose-200 px-3 py-2 rounded-xl border border-rose-300 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    移至回收桶
                  </button>
                </div>
              )}
            </div>

            {/* 分層按鈕切換面板：
                1. 開課年級（高一/高二/高三，單一選項自動隱藏）
                2. 換行：課程類別（多元選修/加深加廣/部定必修/校訂必修/原班選修，單一選項自動隱藏）
                3. 授課老師分頁（直接切換具體老師） */}
            {(availableGradesInGroup.length > 1 ||
              availableCategoriesInGrade.length > 1 ||
              availableTeachersInView.length > 0) && (
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#b7e4c7] shadow-xs space-y-3.5">
                {/* 第一排：開課年級（若只有一個年級則自動隱藏） */}
                {availableGradesInGroup.length > 1 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#1b4332] flex items-center gap-1.5 min-w-[84px]">
                      <Layers className="w-4 h-4 text-[#2d6a4f]" />
                      開課年級：
                    </span>
                    {availableGradesInGroup.map((gradeItem) => {
                      const isSelected = selectedGradeTab === gradeItem;
                      return (
                        <button
                          key={gradeItem}
                          onClick={() => setSelectedGradeTab(gradeItem)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                            isSelected
                              ? 'bg-[#1b4332] text-white shadow-xs'
                              : 'bg-[#f4f9f6] text-slate-700 hover:bg-[#e9f5ee] border border-slate-200'
                          }`}
                        >
                          {gradeItem}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 第二排（換行）：課程類別（若在該年級下只有一種類別則自動隱藏） */}
                {availableCategoriesInGrade.length > 1 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#1b4332] flex items-center gap-1.5 min-w-[84px]">
                      <BookOpen className="w-4 h-4 text-[#2d6a4f]" />
                      課程類別：
                    </span>
                    {availableCategoriesInGrade.map((catItem) => {
                      const isSelected = selectedCategoryTab === catItem;
                      return (
                        <button
                          key={catItem}
                          onClick={() => setSelectedCategoryTab(catItem)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                            isSelected
                              ? 'bg-[#1b4332] text-white shadow-xs'
                              : 'bg-[#f4f9f6] text-slate-700 hover:bg-[#e9f5ee] border border-slate-200'
                          }`}
                        >
                          {catItem}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 第三排：不同授課老師分頁 */}
                {availableTeachersInView.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#1b4332] flex items-center gap-1.5 min-w-[84px]">
                      <Users className="w-4 h-4 text-[#2d6a4f]" />
                      授課老師：
                    </span>
                    {availableTeachersInView.map((teacherName) => (
                      <button
                        key={teacherName}
                        onClick={() => setSelectedTeacherFilter(teacherName)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                          selectedTeacherFilter === teacherName
                            ? 'bg-[#2d6a4f] text-white shadow-xs'
                            : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                        }`}
                      >
                        {teacherName}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 課程基本資訊卡片 */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-40 h-40 bg-[#d8f3dc]/40 rounded-bl-full -z-0 pointer-events-none" />

              <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeDisplayInfo.categories.map((cat, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-full text-xs font-bold bg-[#1b4332] text-white"
                      >
                        {cat}
                      </span>
                    ))}
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#e9f5ee] text-[#1b4332]">
                      {activeDisplayInfo.grades.join(' / ')}・{activeDisplayInfo.groups.join(' / ')}
                    </span>
                    {activeDisplayInfo.subject && activeDisplayInfo.subject !== '其他' && (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        {activeDisplayInfo.subject}領域
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {activeCourseGroup.name}
                  </h1>

                  {/* 授課老師列表顯示 */}
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 font-medium">
                    <Users className="w-4 h-4 text-[#2d6a4f] shrink-0" />
                    <span>授課老師：</span>
                    {activeDisplayInfo.teachers.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {activeDisplayInfo.teachers.map((t, idx) => (
                          <button
                            key={idx}
                            onClick={() => setSelectedTeacherFilter(t)}
                            className={`px-2.5 py-0.5 rounded-lg font-semibold text-xs border transition ${
                              selectedTeacherFilter === t
                                ? 'bg-[#1b4332] text-white border-[#1b4332]'
                                : 'bg-[#e9f5ee] text-[#1b4332] border-[#b7e4c7] hover:bg-[#d8f3dc]'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">尚未指定（依學校選課公告為準）</span>
                    )}
                  </div>

                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed pt-1 whitespace-pre-line">
                    {activeDisplayInfo.description}
                  </p>

                  {/* 課程特色標籤 */}
                  <div className="flex flex-wrap gap-2 pt-2">
                    {activeDisplayInfo.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200/70"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 右側心得數量與立刻分享行動卡片 */}
                <div className="bg-[#f4f9f6] border border-[#b7e4c7] rounded-2xl p-5 flex flex-col items-center justify-center text-center min-w-[210px] shrink-0">
                  <span className="text-xs font-semibold text-[#2d6a4f] uppercase tracking-wider">
                    {selectedTeacherFilter
                      ? `${selectedTeacherFilter} 的回饋`
                      : `${selectedGradeTab || ''}・${selectedCategoryTab || ''} 回饋`}
                  </span>
                  <div className="text-4xl font-black text-[#1b4332] my-1">
                    {filteredReviews.length}
                    <span className="text-base font-bold text-slate-500 ml-1">則心得</span>
                  </div>
                  <button
                    onClick={() => {
                      const targetId = currentVariant
                        ? currentVariant.id
                        : activeCourseGroup.variants[0]?.id;
                      openContributeModal(targetId, true);
                    }}
                    className="mt-3 w-full py-2.5 px-4 rounded-xl bg-[#1b4332] hover:bg-[#2d6a4f] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    我也修過這門課
                  </button>
                </div>
              </div>
            </div>

            {/* 學長姐修課心得留言區 */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-[#1b4332]" />
                  修課心得與選課建議 ({filteredReviews.length})
                  {selectedTeacherFilter && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#e9f5ee] text-[#1b4332]">
                      {selectedTeacherFilter}
                    </span>
                  )}
                </h2>
              </div>

              {filteredReviews.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 text-center border border-dashed border-slate-300 space-y-3">
                  <p className="text-slate-500 text-sm">
                    {selectedTeacherFilter
                      ? `目前還沒有「${selectedTeacherFilter}」的修課心得，快來當第一位造福學弟妹的松高人吧！`
                      : '這個分頁目前還沒有人留下心得，快來當第一位造福學弟妹的松高人吧！'}
                  </p>
                  <button
                    onClick={() => {
                      const targetId = currentVariant
                        ? currentVariant.id
                        : activeCourseGroup.variants[0]?.id;
                      openContributeModal(targetId, true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1b4332] text-white text-xs font-bold hover:bg-[#2d6a4f] transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    立刻寫下第一則心得
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredReviews.map((review) => (
                    <div
                      key={review.id}
                      className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-4 hover:border-[#52b788] transition relative"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#e9f5ee] text-[#1b4332]">
                              {review.semester} 學期
                            </span>
                            <span className="text-xs font-medium text-slate-500">
                              {review.grade}修課
                            </span>
                            {review.teacher && review.teacher !== '未指定老師' && (
                              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-800 border border-sky-200">
                                授課：{review.teacher}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {review.isSeniorBadge && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Award className="w-3 h-3 text-amber-500" />
                                學長姐經驗傳承
                              </span>
                            )}
                            {isAdmin && (
                              <button
                                onClick={() => handleDeleteReview(review._variantId, review.id)}
                                title="管理員將這則留言移至回收桶"
                                className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-slate-700 text-sm leading-relaxed whitespace-pre-line">
                          「{review.comment}」
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">— {review.author}</span>
                        <span>真實修課回饋</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ================= 視圖 A：首頁課程總覽與搜尋 ================= */
          <div className="space-y-7">
            {/* Hero 搜尋橫幅 */}
            <div className="bg-gradient-to-br from-[#1b4332] via-[#23533e] to-[#2d6a4f] rounded-3xl p-6 sm:p-10 text-white shadow-lg relative overflow-hidden">
              <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-white/5 rounded-full pointer-events-none" />
              <div className="absolute right-20 -top-12 w-40 h-40 bg-[#95d5b2]/10 rounded-full pointer-events-none" />

              <div className="relative z-10 max-w-3xl space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-[#d8f3dc] text-xs font-semibold backdrop-blur-sm">
                  <HeartHandshake className="w-4 h-4 text-[#95d5b2]" />
                  免註冊帳號・直接瀏覽與分享・專屬於松高人的選課指南
                </div>

                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-snug">
                  選課前先來「課課相傳」看看，
                  <br className="hidden sm:block" />
                  找到最適合你的松高好課！
                </h1>

                <p className="text-sm sm:text-base text-[#d8f3dc]/90 leading-relaxed max-w-2xl">
                  彙整松山高中多元選修、加深加廣與必修課程的真實上課方式、評量比例與學長姐建議。不打分數、不貼標籤，用最溫暖真實的經驗傳承幫助彼此。
                </p>

                {/* 搜尋輸入框 + 快速搜尋 ▾ 按鈕 */}
                <div className="pt-2 space-y-2.5 max-w-2xl">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="搜尋課程名稱、授課老師或關鍵字..."
                        className="w-full pl-12 pr-10 py-3.5 sm:py-4 rounded-2xl bg-white text-slate-800 placeholder-slate-400 text-sm sm:text-base shadow-md focus:outline-none focus:ring-4 focus:ring-[#95d5b2]/40"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsQuickSearchOpen((prev) => !prev)}
                      className={`px-4 py-3.5 sm:py-4 rounded-2xl font-bold text-sm shadow-md flex items-center justify-center gap-1.5 shrink-0 transition border ${
                        isQuickSearchOpen || selectedSubjectDomain
                          ? 'bg-[#d8f3dc] text-[#1b4332] border-white'
                          : 'bg-white/15 hover:bg-white/25 text-white border-white/25 backdrop-blur-sm'
                      }`}
                    >
                      <span>
                        {selectedSubjectDomain ? `領域：${selectedSubjectDomain}` : '快速搜尋'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          isQuickSearchOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {/* 展開後的快速搜尋領域面板 */}
                  {isQuickSearchOpen && (
                    <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 shadow-xl border border-[#b7e4c7] text-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#1b4332]">
                          依學科領域一鍵快找：
                        </span>
                        {selectedSubjectDomain && (
                          <button
                            type="button"
                            onClick={() => setSelectedSubjectDomain(null)}
                            className="text-[11px] font-bold text-rose-600 hover:underline"
                          >
                            清除領域篩選
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {SUBJECT_DOMAINS.map((domain) => {
                          const isSelected = selectedSubjectDomain === domain;
                          return (
                            <button
                              key={domain}
                              type="button"
                              onClick={() =>
                                setSelectedSubjectDomain(isSelected ? null : domain)
                              }
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                                isSelected
                                  ? 'bg-[#1b4332] text-white shadow-xs'
                                  : 'bg-[#f4f9f6] text-slate-700 hover:bg-[#d8f3dc] border border-slate-200'
                              }`}
                            >
                              {domain}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#b7e4c7]">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    已收錄 <strong>{groupedCourses.length}</strong> 門松高課程
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    累積 <strong>{totalReviewsCount}</strong> 則學長姐真實心得
                  </span>
                </div>
              </div>
            </div>

            {/* 分類篩選列 */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {FILTER_TABS.map((tab) => {
                  const isActive = activeFilter === tab;
                  return (
                    <button
                      key={tab}
                      onClick={() => setActiveFilter(tab)}
                      className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                        isActive
                          ? 'bg-[#1b4332] text-white shadow-sm'
                          : 'bg-white text-slate-600 hover:bg-[#e9f5ee] hover:text-[#1b4332] border border-slate-200/80'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-medium text-slate-500">
                顯示 {filteredGroupedCourses.length} 門課程
              </span>
            </div>

            {/* 課程卡片網格 */}
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="bg-white rounded-2xl p-6 border border-slate-200/70 animate-pulse space-y-4 h-60"
                  >
                    <div className="h-5 bg-slate-200 rounded w-1/3" />
                    <div className="h-7 bg-slate-200 rounded w-3/4" />
                    <div className="h-16 bg-slate-100 rounded w-full" />
                  </div>
                ))}
              </div>
            ) : filteredGroupedCourses.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#e9f5ee] text-[#1b4332] flex items-center justify-center mx-auto">
                  <BookOpen className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-800">
                    {groupedCourses.length === 0
                      ? '目前資料庫還是全新的起步狀態！'
                      : '找不到符合條件的課程'}
                  </h3>
                  <p className="text-sm text-slate-500">
                    {groupedCourses.length === 0
                      ? '點擊下方按鈕新增第一門松山高中課程（授課老師可先留白沒關係喔！）。'
                      : '試試看切換其他分類，或者直接幫松高資料庫新增這門課！'}
                  </p>
                </div>
                <div className="flex justify-center gap-3 pt-2">
                  {searchQuery || selectedSubjectDomain || activeFilter !== '全部課程' ? (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedSubjectDomain(null);
                        setActiveFilter('全部課程');
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                    >
                      清除篩選條件
                    </button>
                  ) : null}
                  <button
                    onClick={() => setIsAddCourseOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-[#1b4332] text-white text-xs font-bold hover:bg-[#2d6a4f] inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <FolderPlus className="w-4 h-4" />
                    新增第一門松高課程
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredGroupedCourses.map((group) => {
                  const reviewCount = group.allReviews.length;
                  const latestReview = group.allReviews[0];
                  const hasMultipleOptions =
                    group.variants.length > 1 || group.allTeachers.length > 1;

                  return (
                    <div
                      key={group.key}
                      onClick={() => setSelectedCourseKey(group.key)}
                      className="group bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-[#40916c] transition-all cursor-pointer flex flex-col justify-between gap-4 relative"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {group.categories.map((cat, idx) => (
                              <span
                                key={idx}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#e9f5ee] text-[#1b4332]"
                              >
                                {cat}
                              </span>
                            ))}
                            {group.subjects.filter((s) => s && s !== '其他').map((sub, idx) => (
                              <span
                                key={`sub_${idx}`}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70"
                              >
                                {sub}
                              </span>
                            ))}
                          </div>
                          <span className="text-xs font-medium text-slate-500">
                            {group.grades.join(' / ')}
                          </span>
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-[#1b4332] transition line-clamp-1">
                              {group.name}
                            </h3>
                            {hasMultipleOptions && (
                              <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                多版本/多師
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-medium mt-0.5 line-clamp-1">
                            授課老師：
                            {group.allTeachers.length > 0
                              ? group.allTeachers.join('、')
                              : '尚未指定（依選課公告）'}
                          </p>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          {group.bestDescription}
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {group.allTags.slice(0, 3).map((tag, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        {latestReview ? (
                          <div className="bg-[#f8faf9] rounded-xl p-2.5 text-xs text-slate-600 line-clamp-2 italic">
                            「{latestReview.comment}」
                          </div>
                        ) : (
                          <div className="bg-slate-50 rounded-xl p-2.5 text-xs text-slate-400 text-center">
                            尚無心得，點此搶先分享！
                          </div>
                        )}

                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-[#2d6a4f] flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {reviewCount} 則修課心得
                          </span>
                          <span className="text-[#1b4332] group-hover:translate-x-1 transition-transform">
                            {hasMultipleOptions ? '點入選擇分頁 →' : '查看詳情 →'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 頁尾：加入「問題與錯誤回報」，管理員後台僅保留純鎖頭圖示 */}
      <footer className="bg-white border-t border-slate-200/80 py-6 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#1b4332]">課課相傳</span>
            <span>｜臺北市立松山高級中學 學生自主選課互助平台</span>
          </div>
          <div className="flex items-center gap-4">
            <span>免註冊・免登入・友善交流</span>
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-[#1b4332] font-medium transition"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>問題與錯誤回報</span>
            </button>
            <button
              onClick={() => {
                if (isAdmin) {
                  setIsAdmin(false);
                  showToast('已登出管理員後台', 'success');
                } else {
                  setIsAdminLoginOpen(true);
                }
              }}
              aria-label="管理員模式"
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#1b4332] hover:bg-slate-100 transition"
            >
              {isAdmin ? <Unlock className="w-3.5 h-3.5 text-amber-600" /> : <Lock className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </footer>

      {/* ================= 彈窗 1：免註冊分享修課心得（內頁點入時自動鎖定該課程） ================= */}
      {isContributeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">分享你的修課心得</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  免登入帳號，直接填寫就能造福學弟妹！（心得不限字數）
                </p>
              </div>
              <button
                onClick={() => setIsContributeOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {courses.length === 0 ? (
              <div className="py-8 text-center space-y-4">
                <p className="text-sm text-slate-600">
                  目前還沒有任何課程喔！請先建立一門課程後再分享心得。
                </p>
                <button
                  onClick={() => {
                    setIsContributeOpen(false);
                    setIsAddCourseOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#1b4332] text-white text-xs font-bold"
                >
                  前往新增課程
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddReview} className="space-y-4">
                {/* 1. 課程欄位：在課程內頁點入時鎖定不可更改，防止按錯別堂課 */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    1. {isCourseLockedInReview ? '填寫心得的課程（已鎖定當下瀏覽課程）' : '選擇你修過的課程 *'}
                  </label>
                  {isCourseLockedInReview ? (
                    (() => {
                      const lockedObj = courses.find((c) => c.id === reviewForm.courseId);
                      return (
                        <div className="w-full px-3.5 py-2.5 rounded-xl border border-[#b7e4c7] bg-[#f4f9f6] text-sm font-bold text-[#1b4332] flex items-center justify-between">
                          <span>
                            {lockedObj
                              ? `${lockedObj.name}（${lockedObj.grade}・${lockedObj.category}）`
                              : '已鎖定課程'}
                          </span>
                          <Lock className="w-3.5 h-3.5 text-[#2d6a4f] shrink-0" />
                        </div>
                      );
                    })()
                  ) : (
                    <select
                      value={reviewForm.courseId}
                      onChange={(e) => handleReviewCourseChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1b4332]"
                      required
                    >
                      <option value="" disabled>
                        -- 請選擇松山高中課程 --
                      </option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}（{c.grade}・{c.category}）
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* 2. 選擇或補充當時的授課老師 */}
                {reviewForm.courseId && (
                  <div className="bg-[#f4f9f6] p-3.5 rounded-2xl border border-[#b7e4c7]/70 space-y-2.5">
                    <label className="block text-xs font-bold text-[#1b4332]">
                      2. 當時的授課老師是哪一位？（選填）
                    </label>
                    <select
                      value={reviewForm.teacherChoice}
                      onChange={(e) =>
                        setReviewForm({ ...reviewForm, teacherChoice: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1b4332]"
                    >
                      {(() => {
                        const selectedCourseObj = courses.find(
                          (c) => c.id === reviewForm.courseId
                        );
                        const teachers = selectedCourseObj
                          ? getCourseTeachers(selectedCourseObj)
                          : [];
                        return (
                          <>
                            {teachers.map((t, idx) => (
                              <option key={idx} value={t}>
                                {t}
                              </option>
                            ))}
                            <option value="未指定 / 忘記老師">未指定 / 忘記老師</option>
                            <option value="__custom__">+ 自行輸入其他授課老師姓名</option>
                          </>
                        );
                      })()}
                    </select>

                    {reviewForm.teacherChoice === '__custom__' && (
                      <input
                        type="text"
                        value={reviewForm.customTeacher}
                        onChange={(e) =>
                          setReviewForm({ ...reviewForm, customTeacher: e.target.value })
                        }
                        placeholder="請輸入老師姓氏或全名（例如：王大明）"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1b4332]"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      修課學期
                    </label>
                    <select
                      value={reviewForm.semester}
                      onChange={(e) => setReviewForm({ ...reviewForm, semester: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1b4332]"
                    >
                      {semesters.map((sem) => (
                        <option key={sem} value={sem}>
                          {sem} 學期
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      當時年級
                    </label>
                    <select
                      value={reviewForm.grade}
                      onChange={(e) => setReviewForm({ ...reviewForm, grade: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1b4332]"
                    >
                      <option value="高一">高一</option>
                      <option value="高二">高二</option>
                      <option value="高三">高三</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    你的署名 / 暱稱（選填，留白將顯示為「熱心松高同學」）
                  </label>
                  <input
                    type="text"
                    value={reviewForm.author}
                    onChange={(e) => setReviewForm({ ...reviewForm, author: e.target.value })}
                    placeholder="例如：308 學長、熱愛程式的高二生"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    修課心得與選課建議 *
                  </label>
                  <textarea
                    rows={4}
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                    placeholder="可以分享：上課都在做什麼？老師的教學風格？有沒有分組報告或期末考？推薦給什麼樣的同學選修？"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                    required
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsContributeOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#1b4332] hover:bg-[#2d6a4f] text-white flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isSubmitting ? '發佈中...' : '送出心得'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================= 彈窗 2：新增一門松高課程（簡介上限 150 字、同課名類別年級自動合併） ================= */}
      {isAddCourseOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">新增松山高中課程</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  課名＋類別＋年級相同時會自動合併；不同年級或類別則建立分頁
                </p>
              </div>
              <button
                onClick={() => setIsAddCourseOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">課程名稱 *</label>
                <input
                  type="text"
                  value={courseForm.name}
                  onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                  placeholder="例如：人工智慧導論、日常心理學"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  授課老師（選填，若有多位老師請用逗號分隔）
                </label>
                <input
                  type="text"
                  value={courseForm.teachersText}
                  onChange={(e) => setCourseForm({ ...courseForm, teachersText: e.target.value })}
                  placeholder="例如：林雅婷, 陳建宏（若尚未公布可先留白）"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">課程類別</label>
                  <select
                    value={courseForm.category}
                    onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    {COURSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">學科領域</label>
                  <select
                    value={courseForm.subject}
                    onChange={(e) => setCourseForm({ ...courseForm, subject: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    {SUBJECT_DOMAINS.map((domain) => (
                      <option key={domain} value={domain}>
                        {domain}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">開課年級</label>
                  <select
                    value={courseForm.grade}
                    onChange={(e) => setCourseForm({ ...courseForm, grade: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    <option value="高一">高一</option>
                    <option value="高二">高二</option>
                    <option value="高三">高三</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">適用班群</label>
                  <input
                    type="text"
                    value={courseForm.group}
                    onChange={(e) => setCourseForm({ ...courseForm, group: e.target.value })}
                    placeholder="不限班群"
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#1b4332]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  課程特色標籤（用逗號分隔）
                </label>
                <input
                  type="text"
                  value={courseForm.teachingStyleText}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, teachingStyleText: e.target.value })
                  }
                  placeholder="例如：分組報告, 實作體驗, 無筆試"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    課程簡介（選填，上限 {DESCRIPTION_MAX_LENGTH} 字）
                  </label>
                  <span
                    className={`text-[11px] font-semibold ${
                      courseForm.description.length >= DESCRIPTION_MAX_LENGTH
                        ? 'text-rose-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {courseForm.description.length} / {DESCRIPTION_MAX_LENGTH} 字
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  value={courseForm.description}
                  onChange={(e) =>
                    setCourseForm({
                      ...courseForm,
                      description: e.target.value.slice(0, DESCRIPTION_MAX_LENGTH)
                    })
                  }
                  placeholder="簡單介紹這門課的大綱或上課內容（限 150 字內）..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddCourseOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#1b4332] hover:bg-[#2d6a4f] text-white flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  {isSubmitting ? '處理中...' : '確認新增課程'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= 彈窗 3：管理員後台登入 ================= */}
      {isAdminLoginOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#1b4332]" />
                管理員後台登入
              </h3>
              <button
                onClick={() => setIsAdminLoginOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              登入後可編輯課程資訊、管理學期選項、檢視錯誤回報與回收桶。
            </p>
            <form onSubmit={handleAdminLogin} className="space-y-3">
              <input
                type="password"
                value={adminInputPassword}
                onChange={(e) => setAdminInputPassword(e.target.value)}
                placeholder="請輸入管理員密碼"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                autoFocus
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#1b4332] hover:bg-[#2d6a4f] text-white text-xs font-bold transition"
              >
                進入管理模式
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= 彈窗 4：管理員編輯課程資料 ================= */}
      {editingCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">管理員：編輯課程資訊</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  可整理合併後的簡介文字、修正課名或補齊授課老師
                </p>
              </div>
              <button
                onClick={() => setEditingCourse(null)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCourseEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">課程名稱 *</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  授課老師清單（多位老師請用逗號分隔）
                </label>
                <input
                  type="text"
                  value={editForm.teachersText}
                  onChange={(e) => setEditForm({ ...editForm, teachersText: e.target.value })}
                  placeholder="例如：林雅婷 老師, 陳建宏 老師"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">課程類別</label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    {COURSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">學科領域</label>
                  <select
                    value={editForm.subject}
                    onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    {SUBJECT_DOMAINS.map((domain) => (
                      <option key={domain} value={domain}>
                        {domain}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">開課年級</label>
                  <select
                    value={editForm.grade}
                    onChange={(e) => setEditForm({ ...editForm, grade: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    <option value="高一">高一</option>
                    <option value="高二">高二</option>
                    <option value="高三">高三</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">適用班群</label>
                  <input
                    type="text"
                    value={editForm.group}
                    onChange={(e) => setEditForm({ ...editForm, group: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#1b4332]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  課程特色標籤（用逗號分隔）
                </label>
                <input
                  type="text"
                  value={editForm.teachingStyleText}
                  onChange={(e) =>
                    setEditForm({ ...editForm, teachingStyleText: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    課程簡介（上限 {DESCRIPTION_MAX_LENGTH} 字）
                  </label>
                  <span
                    className={`text-[11px] font-semibold ${
                      editForm.description.length >= DESCRIPTION_MAX_LENGTH
                        ? 'text-rose-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {editForm.description.length} / {DESCRIPTION_MAX_LENGTH} 字
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      description: e.target.value.slice(0, DESCRIPTION_MAX_LENGTH)
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingCourse(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#1b4332] hover:bg-[#2d6a4f] text-white shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? '儲存中...' : '儲存修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= 彈窗 5：管理員學期選單設定 ================= */}
      {isSemesterModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#1b4332]" />
                  管理員：修課學期選單設定
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  同學在「分享心得」時看到的學期下拉選單
                </p>
              </div>
              <button
                onClick={() => setIsSemesterModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSemester} className="flex gap-2">
              <input
                type="text"
                value={newSemesterInput}
                onChange={(e) => setNewSemesterInput(e.target.value)}
                placeholder="輸入新學期（例如：116-1）"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1b4332] hover:bg-[#2d6a4f] text-white text-xs font-bold shrink-0"
              >
                + 新增學期
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto pt-1">
              {semesters.map((sem, idx) => (
                <div
                  key={sem}
                  className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">{sem} 學期</span>
                    {idx === 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e9f5ee] text-[#1b4332]">
                        預設最新
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleRemoveSemester(sem)}
                    className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg transition"
                  >
                    移除
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsSemesterModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 彈窗 6：同學錯誤回報與建議 ================= */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Flag className="w-4 h-4 text-[#1b4332]" />
                  問題與錯誤回報
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  發現課程資訊有誤、重複課名或網頁小問題？歡迎告訴我們！
                </p>
              </div>
              <button
                onClick={() => setIsReportModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddBugReport} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">回報類型</label>
                <select
                  value={reportForm.category}
                  onChange={(e) => setReportForm({ ...reportForm, category: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1b4332]"
                >
                  <option value="課程資訊有誤">課程資訊有誤（課名/老師/年級錯誤）</option>
                  <option value="重複課程需合併">有重複課程需要合併整理</option>
                  <option value="不當留言檢舉">不當留言或灌水檢舉</option>
                  <option value="網頁功能異常">網頁操作或顯示異常</option>
                  <option value="其他功能建議">其他功能建議</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  相關課程名稱（選填）
                </label>
                <input
                  type="text"
                  value={reportForm.relatedCourse}
                  onChange={(e) =>
                    setReportForm({ ...reportForm, relatedCourse: e.target.value })
                  }
                  placeholder="例如：日常心理學"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  詳細問題說明 *
                </label>
                <textarea
                  rows={3}
                  value={reportForm.description}
                  onChange={(e) =>
                    setReportForm({ ...reportForm, description: e.target.value })
                  }
                  placeholder="請描述你發現的問題或希望改進的地方..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  暱稱或聯絡方式（選填）
                </label>
                <input
                  type="text"
                  value={reportForm.contact}
                  onChange={(e) => setReportForm({ ...reportForm, contact: e.target.value })}
                  placeholder="例如：205 某同學"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1b4332]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#1b4332] hover:bg-[#2d6a4f] text-white flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isSubmitting ? '送出中...' : '送出回報'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= 彈窗 7：管理員檢視錯誤回報收集箱 ================= */}
      {isReportsAdminOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Flag className="w-4 h-4 text-[#1b4332]" />
                  管理員後台：錯誤回報與建議收集箱 ({bugReports.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  檢視全校同學回報的課程錯誤或網站改進建議
                </p>
              </div>
              <button
                onClick={() => setIsReportsAdminOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {bugReports.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  目前還沒有任何錯誤回報紀錄喔！
                </div>
              ) : (
                bugReports.map((rep) => (
                  <div
                    key={rep.id}
                    className={`p-4 rounded-2xl border transition space-y-2 ${
                      rep.resolved
                        ? 'bg-slate-50/70 border-slate-200 opacity-70'
                        : 'bg-white border-sky-200 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            rep.resolved
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-sky-100 text-sky-900'
                          }`}
                        >
                          {rep.category}
                        </span>
                        {rep.relatedCourse && (
                          <span className="text-xs font-bold text-[#1b4332]">
                            課程：{rep.relatedCourse}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleToggleReportResolved(rep.id, rep.resolved)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                            rep.resolved
                              ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{rep.resolved ? '已處理' : '標記已處理'}</span>
                        </button>
                        <button
                          onClick={() => handleDeleteBugReport(rep.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                          title="刪除此筆回報"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 whitespace-pre-line">{rep.description}</p>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                      <span>回報人：{rep.contact}</span>
                      <span>
                        {rep.createdAt
                          ? new Date(rep.createdAt).toLocaleString('zh-TW', {
                              month: 'numeric',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : ''}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsReportsAdminOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                關閉視窗
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 彈窗 8：管理員後台回收桶（暫存刪除與一鍵還原） ================= */}
      {isTrashModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-[#1b4332]" />
                  管理員後台：回收桶暫存區 ({trashItems.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  刪除的課程或心得會先暫存在這裡防止誤刪，確認無誤再永久刪除即可
                </p>
              </div>
              <button
                onClick={() => setIsTrashModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {trashItems.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  回收桶目前是空的喔！
                </div>
              ) : (
                trashItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            item.type === 'course'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-sky-100 text-sky-900'
                          }`}
                        >
                          {item.type === 'course' ? '整筆課程' : '修課心得'}
                        </span>
                        <span className="text-xs font-bold text-slate-800">{item.title}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleRestoreTrashItem(item)}
                          disabled={isSubmitting}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#1b4332] text-white hover:bg-[#2d6a4f] flex items-center gap-1 transition disabled:opacity-50"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>一鍵還原</span>
                        </button>
                        <button
                          onClick={() => handlePermanentDeleteTrash(item.id)}
                          className="px-2.5 py-1 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
                        >
                          永久刪除
                        </button>
                      </div>
                    </div>

                    {item.type === 'review' && item.reviewData?.comment && (
                      <p className="text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100 line-clamp-2">
                        「{item.reviewData.comment}」
                      </p>
                    )}

                    {item.type === 'course' && item.courseData?.description && (
                      <p className="text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100 line-clamp-2">
                        {item.courseData.description}
                      </p>
                    )}

                    <div className="text-[11px] text-slate-400">
                      刪除時間：
                      {item.deletedAt
                        ? new Date(item.deletedAt).toLocaleString('zh-TW', {
                            month: 'numeric',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        : ''}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsTrashModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                關閉視窗
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
