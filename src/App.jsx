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
  Filter,
  Calendar,
  Layers,
  GitMerge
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

// 預設學期選項（已加入 115-2 與 115-1，且管理員後台可隨時新增修改）
const DEFAULT_SEMESTERS = ['115-2', '115-1', '114-2', '114-1', '113-2', '113-1'];

const INITIAL_COURSES = [];

const FILTER_TABS = ['全部課程', '多元選修', '加深加廣', '部定必修', '校訂必修', '高一', '高二', '高三'];

const GRADE_ORDER = { '高一': 1, '高二': 2, '高三': 3 };

// 標準化課程名稱（去除前後與多餘空白、轉小寫，用於比對是否為同一門課）
const normalizeCourseName = (name) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

// 工具函式：取得單筆課程文件的老師陣列（相容舊資料格式）
const getCourseTeachers = (course) => {
  if (Array.isArray(course.teachers) && course.teachers.length > 0) {
    return course.teachers;
  }
  if (course.teacher && course.teacher.trim() && course.teacher !== '依學校選課公告為準') {
    return [course.teacher.trim()];
  }
  return [];
};

export default function App() {
  // 連線與資料庫狀態
  const [user, setUser] = useState(null);
  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState(DEFAULT_SEMESTERS);
  const [isLoading, setIsLoading] = useState(true);
  const isCloudConnected = Boolean(db && user);

  // 介面導航與篩選狀態（改用標準化課程名稱作為群組主鍵，支援跨年級同課名切換）
  const [selectedCourseKey, setSelectedCourseKey] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState('ALL'); // 課程內頁：年級/班群版本切換
  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState('全部老師'); // 課程內頁：授課老師切換

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('全部課程');

  // 管理員後台狀態
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [adminInputPassword, setAdminInputPassword] = useState('');
  const [isSemesterModalOpen, setIsSemesterModalOpen] = useState(false);
  const [newSemesterInput, setNewSemesterInput] = useState('');

  // 彈窗狀態
  const [isContributeOpen, setIsContributeOpen] = useState(false);
  const [isAddCourseOpen, setIsAddCourseOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);

  // Toast 提示訊息
  const [toast, setToast] = useState(null);

  // 表單狀態：新增修課心得
  const [reviewForm, setReviewForm] = useState({
    courseId: '',
    teacherChoice: '',
    customTeacher: '',
    semester: DEFAULT_SEMESTERS[0],
    grade: '高二',
    author: '',
    comment: ''
  });

  // 表單狀態：新增一門新課程
  const [courseForm, setCourseForm] = useState({
    name: '',
    teachersText: '',
    category: '多元選修',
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
    grade: '高二',
    group: '不限班群',
    teachingStyleText: '',
    description: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // 1. 背景自動匿名連線與即時同步課程清單、學期設定
  useEffect(() => {
    if (!auth || !db) {
      try {
        const savedLocal = localStorage.getItem('keke_sssh_local_courses');
        if (savedLocal) {
          setCourses(JSON.parse(savedLocal));
        } else {
          setCourses(INITIAL_COURSES);
        }
        const savedSemesters = localStorage.getItem('keke_sssh_local_semesters');
        if (savedSemesters) {
          setSemesters(JSON.parse(savedSemesters));
        }
      } catch {
        setCourses(INITIAL_COURSES);
      }
      setIsLoading(false);
      return;
    }

    let unsubscribeCourses = null;
    let unsubscribeSettings = null;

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

      const settingsDoc = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'general');
      unsubscribeSettings = onSnapshot(
        settingsDoc,
        (docSnap) => {
          if (docSnap.exists() && Array.isArray(docSnap.data().semesters) && docSnap.data().semesters.length > 0) {
            setSemesters(docSnap.data().semesters);
          }
        },
        (error) => {
          console.error('讀取學期設定失敗:', error);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeCourses) unsubscribeCourses();
      if (unsubscribeSettings) unsubscribeSettings();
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

  // 偵測資料庫中是否有「完全重複（課名＋類別＋年級皆相同）」的課程群組
  const duplicateGroups = useMemo(() => {
    const map = new Map();
    courses.forEach((c) => {
      const exactKey = `${normalizeCourseName(c.name)}||${(c.category || '').trim()}||${(c.grade || '').trim()}`;
      if (!map.has(exactKey)) map.set(exactKey, []);
      map.get(exactKey).push(c);
    });
    return Array.from(map.values()).filter((group) => group.length > 1);
  }, [courses]);

  // 管理員功能：一鍵合併所有「課名＋類別＋年級」完全相同的重複課程
  const handleMergeAllDuplicates = async () => {
    if (duplicateGroups.length === 0) {
      showToast('目前資料庫沒有發現完全重複的課程喔！', 'success');
      return;
    }

    setIsSubmitting(true);
    try {
      for (const group of duplicateGroups) {
        // 保留心得數最多（或第一筆）為主課程
        const sorted = [...group].sort((a, b) => (b.reviews?.length || 0) - (a.reviews?.length || 0));
        const primary = sorted[0];
        const duplicates = sorted.slice(1);

        const mergedTeachers = new Set(getCourseTeachers(primary));
        const mergedTags = new Set(primary.teachingStyle || []);
        let mergedDescription = primary.description || '';
        const mergedReviews = [...(primary.reviews || [])];
        const seenReviewIds = new Set(mergedReviews.map((r) => r.id));

        for (const dup of duplicates) {
          getCourseTeachers(dup).forEach((t) => mergedTeachers.add(t));
          (dup.teachingStyle || []).forEach((tag) => mergedTags.add(tag));
          if (
            (!mergedDescription || mergedDescription.includes('歡迎修過課的學長姐補充')) &&
            dup.description &&
            !dup.description.includes('歡迎修過課的學長姐補充')
          ) {
            mergedDescription = dup.description;
          }
          (dup.reviews || []).forEach((r) => {
            if (!seenReviewIds.has(r.id)) {
              seenReviewIds.add(r.id);
              mergedReviews.push(r);
            }
          });
        }

        const updatedFields = {
          teachers: Array.from(mergedTeachers),
          teachingStyle: Array.from(mergedTags),
          description: mergedDescription,
          reviews: mergedReviews
        };

        if (!isCloudConnected) {
          const dupIds = new Set(duplicates.map((d) => d.id));
          updateLocalCourses((prev) =>
            prev
              .filter((c) => !dupIds.has(c.id))
              .map((c) => (c.id === primary.id ? { ...c, ...updatedFields } : c))
          );
        } else {
          await updateDoc(
            doc(db, 'artifacts', appId, 'public', 'data', 'courses', primary.id),
            updatedFields
          );
          for (const dup of duplicates) {
            await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'courses', dup.id));
          }
        }
      }

      showToast(`已成功合併 ${duplicateGroups.length} 組重複課程，所有老師與心得皆已完整保留！`, 'success');
    } catch (err) {
      console.error('合併重複課程失敗:', err);
      showToast('合併時發生錯誤，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 管理員：新增或刪除學期選項
  const saveSemestersList = async (updatedList) => {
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
      const settingsDoc = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'general');
      await setDoc(settingsDoc, { semesters: updatedList }, { merge: true });
    } catch (err) {
      console.error('儲存學期選項失敗:', err);
      showToast('儲存學期設定時發生錯誤，請稍後再試！', 'warning');
    }
  };

  const handleAddSemesterOption = async (e) => {
    e.preventDefault();
    const trimmed = newSemesterInput.trim();
    if (!trimmed) return;
    if (semesters.includes(trimmed)) {
      showToast(`「${trimmed}」已經在學期選單裡面囉！`, 'warning');
      return;
    }
    const nextList = [trimmed, ...semesters];
    await saveSemestersList(nextList);
    setNewSemesterInput('');
    showToast(`已新增學期選項「${trimmed}」！`, 'success');
  };

  const handleRemoveSemesterOption = async (targetSem) => {
    if (semesters.length <= 1) {
      showToast('至少需要保留一個學期選項喔！', 'warning');
      return;
    }
    const nextList = semesters.filter((s) => s !== targetSem);
    await saveSemestersList(nextList);
    showToast(`已移除學期選項「${targetSem}」`, 'success');
  };

  // 將資料庫中「相同課程名稱」的課程聚合為首頁的一張總覽卡片
  const groupedCourses = useMemo(() => {
    const groupsMap = new Map();

    courses.forEach((course) => {
      const key = normalizeCourseName(course.name);
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          name: course.name.trim(),
          variants: []
        });
      }
      groupsMap.get(key).variants.push(course);
    });

    const result = Array.from(groupsMap.values()).map((group) => {
      // 依開課年級排序（高一 -> 高二 -> 高三）
      group.variants.sort(
        (a, b) => (GRADE_ORDER[a.grade] || 99) - (GRADE_ORDER[b.grade] || 99)
      );

      const categories = Array.from(new Set(group.variants.map((v) => v.category).filter(Boolean)));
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

      // 挑選出最完整的一段課程簡介作為總覽簡介
      const bestDescription =
        group.variants.find(
          (v) => v.description && !v.description.includes('歡迎修過課的學長姐補充')
        )?.description ||
        group.variants[0]?.description ||
        '';

      return {
        ...group,
        categories,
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

  // 切換課程群組時，重置內頁的年級版本與老師篩選器
  useEffect(() => {
    setSelectedVariantId('ALL');
    setSelectedTeacherFilter('全部老師');
  }, [selectedCourseKey]);

  // 首頁搜尋與分類篩選
  const filteredGroupedCourses = useMemo(() => {
    return groupedCourses.filter((group) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        group.name.toLowerCase().includes(q) ||
        group.allTeachers.some((t) => t.toLowerCase().includes(q)) ||
        group.variants.some((v) => v.description && v.description.toLowerCase().includes(q));

      const matchesTab =
        activeFilter === '全部課程' ||
        group.categories.includes(activeFilter) ||
        group.grades.includes(activeFilter);

      return matchesSearch && matchesTab;
    });
  }, [groupedCourses, searchQuery, activeFilter]);

  // 當前點進去的課程群組
  const activeCourseGroup = useMemo(() => {
    if (!selectedCourseKey) return null;
    return groupedCourses.find((g) => g.key === selectedCourseKey) || null;
  }, [groupedCourses, selectedCourseKey]);

  // 課程內頁：根據使用者點選的「年級/班別版本」決定目前展示的課程子版本
  const currentVariant = useMemo(() => {
    if (!activeCourseGroup) return null;
    if (selectedVariantId === 'ALL') return null;
    return activeCourseGroup.variants.find((v) => v.id === selectedVariantId) || null;
  }, [activeCourseGroup, selectedVariantId]);

  // 課程內頁：在目前選定的年級版本下，可用的授課老師清單
  const availableTeachersInView = useMemo(() => {
    if (!activeCourseGroup) return [];
    const targetVariants = currentVariant ? [currentVariant] : activeCourseGroup.variants;
    const teacherSet = new Set();

    targetVariants.forEach((v) => {
      getCourseTeachers(v).forEach((t) => teacherSet.add(t));
      (v.reviews || []).forEach((r) => {
        if (r.teacher && r.teacher !== '未指定老師') {
          teacherSet.add(r.teacher);
        }
      });
    });

    return Array.from(teacherSet);
  }, [activeCourseGroup, currentVariant]);

  // 課程內頁：經過「年級版本」與「授課老師」雙重篩選後的心得列表
  const filteredReviews = useMemo(() => {
    if (!activeCourseGroup) return [];
    let list = activeCourseGroup.allReviews;

    if (selectedVariantId !== 'ALL') {
      list = list.filter((r) => r._variantId === selectedVariantId);
    }

    if (selectedTeacherFilter !== '全部老師') {
      list = list.filter((r) => (r.teacher || '未指定老師') === selectedTeacherFilter);
    }

    return list;
  }, [activeCourseGroup, selectedVariantId, selectedTeacherFilter]);

  // 開啟「分享心得」彈窗，自動帶入使用者目前正在瀏覽的年級版本與老師
  const openContributeModal = (preselectedCourseId = null, preselectedTeacher = null) => {
    let targetId = preselectedCourseId;

    if (!targetId && activeCourseGroup) {
      targetId =
        selectedVariantId !== 'ALL'
          ? selectedVariantId
          : activeCourseGroup.variants[0]?.id || '';
    }
    if (!targetId) {
      targetId = courses[0] ? courses[0].id : '';
    }

    const targetCourse = courses.find((c) => c.id === targetId);
    const teachers = targetCourse ? getCourseTeachers(targetCourse) : [];

    let initialTeacherChoice = '未指定 / 忘記老師';
    if (preselectedTeacher && preselectedTeacher !== '全部老師') {
      initialTeacherChoice = preselectedTeacher;
    } else if (selectedTeacherFilter !== '全部老師') {
      initialTeacherChoice = selectedTeacherFilter;
    } else if (teachers.length > 0) {
      initialTeacherChoice = teachers[0];
    }

    setReviewForm({
      courseId: targetId,
      teacherChoice: initialTeacherChoice,
      customTeacher: '',
      semester: semesters[0] || '115-1',
      grade: targetCourse?.grade || '高二',
      author: '',
      comment: ''
    });
    setIsContributeOpen(true);
  };

  // 切換心得表單中的課程版本時，同步更新老師下拉選單與年級
  const handleReviewCourseChange = (newCourseId) => {
    const targetCourse = courses.find((c) => c.id === newCourseId);
    const teachers = targetCourse ? getCourseTeachers(targetCourse) : [];
    setReviewForm((prev) => ({
      ...prev,
      courseId: newCourseId,
      grade: targetCourse?.grade || prev.grade,
      teacherChoice: teachers.length > 0 ? teachers[0] : '未指定 / 忘記老師',
      customTeacher: ''
    }));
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
      showToast('感謝分享！你的修課心得已成功發佈到全校資料庫 🎉', 'success');
    } catch (err) {
      console.error('送出心得失敗:', err);
      showToast('送出時發生一點小問題，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 新增一門松高課程（含：課程名稱 + 課程類別 + 開課年級 皆相同時自動合併！）
  const handleAddCourse = async (e) => {
    e.preventDefault();
    if (!courseForm.name.trim()) {
      showToast('請填寫課程名稱！', 'warning');
      return;
    }

    setIsSubmitting(true);
    const trimmedName = courseForm.name.trim().replace(/\s+/g, ' ');
    const normName = normalizeCourseName(trimmedName);

    const tagsArray = courseForm.teachingStyleText
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    const teachersArray = courseForm.teachersText
      .split(/[,，、/]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.includes('老師') ? t : `${t} 老師`));

    // 【核心防呆】檢查是否已有「課程名稱 + 課程類別 + 開課年級」完全相同的課程
    const exactMatchCourse = courses.find(
      (c) =>
        normalizeCourseName(c.name) === normName &&
        c.category === courseForm.category &&
        c.grade === courseForm.grade
    );

    if (exactMatchCourse) {
      // 自動把新填寫的老師、標籤合併進原本那門課
      const mergedTeachers = Array.from(
        new Set([...getCourseTeachers(exactMatchCourse), ...teachersArray])
      );
      const mergedTags = Array.from(
        new Set([...(exactMatchCourse.teachingStyle || []), ...tagsArray])
      );

      let updatedDescription = exactMatchCourse.description;
      if (
        courseForm.description.trim() &&
        (!updatedDescription || updatedDescription.includes('歡迎修過課的學長姐補充'))
      ) {
        updatedDescription = courseForm.description.trim();
      }

      if (!isCloudConnected) {
        updateLocalCourses((prev) =>
          prev.map((c) =>
            c.id === exactMatchCourse.id
              ? {
                  ...c,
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
            teachers: mergedTeachers,
            teachingStyle: mergedTags,
            description: updatedDescription
          });
        } catch (err) {
          console.error('自動合併課程失敗:', err);
          setIsSubmitting(false);
          showToast('合併課程資料時發生錯誤，請稍後再試！', 'warning');
          return;
        }
      }

      setIsSubmitting(false);
      setIsAddCourseOpen(false);
      setSelectedCourseKey(normName);
      setSelectedVariantId(exactMatchCourse.id);
      setCourseForm({
        name: '',
        teachersText: '',
        category: '多元選修',
        grade: '高二',
        group: '不限班群',
        teachingStyleText: '分組報告, 無筆試',
        description: ''
      });
      showToast(
        `資料庫已有「${exactMatchCourse.grade}・${exactMatchCourse.category}・${exactMatchCourse.name}」，已自動為你合併授課老師並跳轉至課程頁面！`,
        'success'
      );
      return;
    }

    // 若沒有完全重複，則建立新課程文件（若同課名但不同年級/類別，首頁也會自動聚合在同張卡並提供切換！）
    const newCourseData = {
      name: trimmedName,
      teachers: teachersArray,
      category: courseForm.category,
      grade: courseForm.grade,
      group: courseForm.group,
      teachingStyle: tagsArray.length > 0 ? tagsArray : ['依課堂公告'],
      description:
        courseForm.description.trim() ||
        '松山高中選修課程，歡迎修過課的學長姐補充上課方式與心得！',
      reviews: []
    };

    const hasSameNameDifferentVariant = courses.some((c) => normalizeCourseName(c.name) === normName);

    if (!isCloudConnected) {
      const localCourse = { id: `c_${Date.now()}`, ...newCourseData };
      updateLocalCourses((prev) => [localCourse, ...prev]);
      setIsSubmitting(false);
      setIsAddCourseOpen(false);
      setSelectedCourseKey(normName);
      setSelectedVariantId(localCourse.id);
      setCourseForm({
        name: '',
        teachersText: '',
        category: '多元選修',
        grade: '高二',
        group: '不限班群',
        teachingStyleText: '分組報告, 無筆試',
        description: ''
      });
      showToast(
        hasSameNameDifferentVariant
          ? `已新增「${newCourseData.grade}・${newCourseData.name}」，並自動與同名課程整合切換！`
          : `已建立新課程「${newCourseData.name}」（單機暫存模式）！`,
        'success'
      );
      return;
    }

    try {
      const coursesCol = collection(db, 'artifacts', appId, 'public', 'data', 'courses');
      const docRef = await addDoc(coursesCol, newCourseData);
      setIsAddCourseOpen(false);
      setSelectedCourseKey(normName);
      setSelectedVariantId(docRef.id);
      setCourseForm({
        name: '',
        teachersText: '',
        category: '多元選修',
        grade: '高二',
        group: '不限班群',
        teachingStyleText: '分組報告, 無筆試',
        description: ''
      });
      showToast(
        hasSameNameDifferentVariant
          ? `已新增「${newCourseData.grade}・${newCourseData.name}」，點進課程即可自由切換不同年級與老師！`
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
      grade: course.grade || '高二',
      group: course.group || '不限班群',
      teachingStyleText: (course.teachingStyle || []).join(', '),
      description: course.description || ''
    });
    setEditingCourse(course);
  };

  // 管理員：儲存課程編輯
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
      grade: editForm.grade,
      group: editForm.group,
      teachingStyle: tagsArray.length > 0 ? tagsArray : ['依課堂公告'],
      description: editForm.description.trim()
    };

    if (!isCloudConnected) {
      updateLocalCourses((prev) =>
        prev.map((c) => (c.id === editForm.id ? { ...c, ...updatedFields } : c))
      );
      setIsSubmitting(false);
      setEditingCourse(null);
      setSelectedCourseKey(normalizeCourseName(updatedFields.name));
      showToast('課程資料已更新！', 'success');
      return;
    }

    try {
      const courseRef = doc(db, 'artifacts', appId, 'public', 'data', 'courses', editForm.id);
      await updateDoc(courseRef, updatedFields);
      setEditingCourse(null);
      setSelectedCourseKey(normalizeCourseName(updatedFields.name));
      showToast('全校雲端課程資料已更新！', 'success');
    } catch (err) {
      console.error('更新課程失敗:', err);
      showToast('更新失敗，請稍後再試！', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 管理員：刪除單筆課程版本
  const handleDeleteCourse = async (courseId, courseLabel, e) => {
    if (e) e.stopPropagation();
    if (!isCloudConnected) {
      updateLocalCourses((prev) => prev.filter((c) => c.id !== courseId));
      if (selectedVariantId === courseId) setSelectedVariantId('ALL');
      showToast(`已刪除「${courseLabel}」`, 'success');
      return;
    }

    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'courses', courseId));
      if (selectedVariantId === courseId) setSelectedVariantId('ALL');
      showToast(`已從資料庫刪除「${courseLabel}」`, 'success');
    } catch (err) {
      console.error('刪除課程失敗:', err);
      showToast('刪除失敗，請稍後再試！', 'warning');
    }
  };

  // 管理員：刪除單則不當心得
  const handleDeleteReview = async (courseId, reviewId) => {
    const targetCourse = courses.find((c) => c.id === courseId);
    if (!targetCourse) return;

    const remainingReviews = (targetCourse.reviews || []).filter((r) => r.id !== reviewId);

    if (!isCloudConnected) {
      updateLocalCourses((prev) =>
        prev.map((c) => (c.id === courseId ? { ...c, reviews: remainingReviews } : c))
      );
      showToast('已刪除該則心得留言', 'success');
      return;
    }

    try {
      const courseRef = doc(db, 'artifacts', appId, 'public', 'data', 'courses', courseId);
      await updateDoc(courseRef, { reviews: remainingReviews });
      showToast('已從雲端資料庫刪除該則心得留言', 'success');
    } catch (err) {
      console.error('刪除心得失敗:', err);
      showToast('刪除失敗，請稍後再試！', 'warning');
    }
  };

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

  // 課程詳情頁上方要展示的資料（依據目前選擇的「全部年級」或「單一年級版本」動態切換）
  const activeDisplayInfo = useMemo(() => {
    if (!activeCourseGroup) return null;
    if (currentVariant) {
      return {
        categories: [currentVariant.category],
        grades: [currentVariant.grade],
        groups: [currentVariant.group],
        teachers: getCourseTeachers(currentVariant),
        tags: currentVariant.teachingStyle || [],
        description: currentVariant.description,
        reviewCount: (currentVariant.reviews || []).length
      };
    }
    return {
      categories: activeCourseGroup.categories,
      grades: activeCourseGroup.grades,
      groups: activeCourseGroup.groups,
      teachers: activeCourseGroup.allTeachers,
      tags: activeCourseGroup.allTags,
      description: activeCourseGroup.bestDescription,
      reviewCount: activeCourseGroup.allReviews.length
    };
  }, [activeCourseGroup, currentVariant]);

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-800 font-sans selection:bg-[#1b4332] selection:text-white flex flex-col">
      {/* 頂部導航列 */}
      <header className="sticky top-0 z-30 bg-[#1b4332] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            onClick={() => setSelectedCourseKey(null)}
            className="flex items-center gap-2.5 text-left group focus:outline-none"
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
              <p className="text-xs text-[#b7e4c7]/90 hidden sm:block">
                免註冊・免登入・松高同學專屬選課心得互助網
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            {isAdmin && (
              <>
                {duplicateGroups.length > 0 && (
                  <button
                    onClick={handleMergeAllDuplicates}
                    disabled={isSubmitting}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-200 text-rose-950 hover:bg-white transition shadow-sm animate-pulse"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>合併重複 ({duplicateGroups.length})</span>
                  </button>
                )}
                <button
                  onClick={() => setIsSemesterModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-200 text-sky-950 hover:bg-white transition shadow-sm"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">學期設定</span>
                </button>
                <button
                  onClick={() => {
                    setIsAdmin(false);
                    showToast('已退出管理員模式', 'success');
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-500 text-slate-900 hover:bg-amber-400 transition shadow-sm"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">管理中 (登出)</span>
                  <span className="sm:hidden">登出</span>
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
              onClick={() => openContributeModal()}
              className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#d8f3dc] text-[#1b4332] hover:bg-white shadow-sm transition transform active:scale-95"
            >
              <PlusCircle className="w-4 h-4" />
              <span>分享心得</span>
            </button>
          </div>
        </div>
      </header>

      {!isLoading && !isCloudConnected && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs sm:text-sm text-amber-800 flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            目前為<strong>本機展示模式</strong>（資料暫存於此瀏覽器）；完成 Firebase 設定後即可全校同步共享！
          </span>
        </div>
      )}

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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {selectedCourseKey && activeCourseGroup && activeDisplayInfo ? (
          /* ================= 視圖 B：單一課程詳情（支援不同年級/類別與不同老師自由切換） ================= */
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                onClick={() => setSelectedCourseKey(null)}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#1b4332] hover:text-[#2d6a4f] bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm transition"
              >
                <ArrowLeft className="w-4 h-4" />
                返回所有松高課程列表
              </button>

              {isAdmin && (
                <div className="flex items-center gap-2 flex-wrap">
                  {activeCourseGroup.variants.length === 1 || currentVariant ? (
                    <>
                      <button
                        onClick={(e) =>
                          openEditCourseModal(currentVariant || activeCourseGroup.variants[0], e)
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-100 text-amber-900 hover:bg-amber-200 px-3 py-2 rounded-xl border border-amber-300 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        編輯此年級課程
                      </button>
                      <button
                        onClick={(e) => {
                          const target = currentVariant || activeCourseGroup.variants[0];
                          handleDeleteCourse(
                            target.id,
                            `${target.grade}・${target.name}`,
                            e
                          );
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-100 text-rose-800 hover:bg-rose-200 px-3 py-2 rounded-xl border border-rose-300 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        刪除此年級課程
                      </button>
                    </>
                  ) : (
                    <span className="text-xs text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                      提示：點選下方特定年級頁籤即可單獨編輯或刪除該年級版本
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 雙層進階選擇器面板：年級/類別切換 + 授課老師切換 */}
            {(activeCourseGroup.variants.length > 1 || availableTeachersInView.length > 0) && (
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#b7e4c7] shadow-xs space-y-3.5">
                {/* 第一排：不同年級或課程類別切換 */}
                {activeCourseGroup.variants.length > 1 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#1b4332] flex items-center gap-1.5 min-w-[96px]">
                      <Layers className="w-4 h-4 text-[#2d6a4f]" />
                      開課年級版本：
                    </span>
                    <button
                      onClick={() => {
                        setSelectedVariantId('ALL');
                        setSelectedTeacherFilter('全部老師');
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        selectedVariantId === 'ALL'
                          ? 'bg-[#1b4332] text-white shadow-xs'
                          : 'bg-[#f4f9f6] text-slate-700 hover:bg-[#e9f5ee] border border-slate-200'
                      }`}
                    >
                      全部年級總覽 ({activeCourseGroup.allReviews.length})
                    </button>
                    {activeCourseGroup.variants.map((variant) => {
                      const isSelected = selectedVariantId === variant.id;
                      return (
                        <button
                          key={variant.id}
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                            setSelectedTeacherFilter('全部老師');
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                            isSelected
                              ? 'bg-[#1b4332] text-white shadow-xs'
                              : 'bg-[#f4f9f6] text-slate-700 hover:bg-[#e9f5ee] border border-slate-200'
                          }`}
                        >
                          {variant.grade}・{variant.category} ({(variant.reviews || []).length})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 第二排：不同授課老師切換 */}
                {availableTeachersInView.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#1b4332] flex items-center gap-1.5 min-w-[96px]">
                      <Users className="w-4 h-4 text-[#2d6a4f]" />
                      授課老師分流：
                    </span>
                    <button
                      onClick={() => setSelectedTeacherFilter('全部老師')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        selectedTeacherFilter === '全部老師'
                          ? 'bg-[#2d6a4f] text-white shadow-xs'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                      }`}
                    >
                      全部老師
                    </button>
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

            {/* 課程基本資訊卡片（會隨上方年級版本切換動態顯示對應簡介與班群） */}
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
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {activeCourseGroup.name}
                  </h1>

                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 font-medium">
                    <Users className="w-4 h-4 text-[#2d6a4f] shrink-0" />
                    <span>授課老師：</span>
                    {activeDisplayInfo.teachers.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {activeDisplayInfo.teachers.map((t, idx) => (
                          <button
                            key={idx}
                            onClick={() =>
                              setSelectedTeacherFilter((prev) => (prev === t ? '全部老師' : t))
                            }
                            title="點擊可篩選這位老師的心得"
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

                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed pt-1">
                    {activeDisplayInfo.description}
                  </p>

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

                <div className="bg-[#f4f9f6] border border-[#b7e4c7] rounded-2xl p-5 flex flex-col items-center justify-center text-center min-w-[210px] shrink-0">
                  <span className="text-xs font-semibold text-[#2d6a4f] uppercase tracking-wider">
                    {currentVariant ? `${currentVariant.grade}版本回饋` : '全校累積真實回饋'}
                  </span>
                  <div className="text-4xl font-black text-[#1b4332] my-1">
                    {filteredReviews.length}
                    <span className="text-base font-bold text-slate-500 ml-1">則心得</span>
                  </div>
                  <button
                    onClick={() =>
                      openContributeModal(
                        currentVariant ? currentVariant.id : activeCourseGroup.variants[0]?.id
                      )
                    }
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
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-[#1b4332]" />
                  修課心得與選課建議 ({filteredReviews.length})
                  {(selectedVariantId !== 'ALL' || selectedTeacherFilter !== '全部老師') && (
                    <span className="text-xs font-medium text-[#2d6a4f] bg-[#e9f5ee] px-2.5 py-1 rounded-full">
                      已套用篩選條件
                    </span>
                  )}
                </h2>

                {(selectedVariantId !== 'ALL' || selectedTeacherFilter !== '全部老師') && (
                  <button
                    onClick={() => {
                      setSelectedVariantId('ALL');
                      setSelectedTeacherFilter('全部老師');
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-[#1b4332] underline"
                  >
                    顯示這門課的所有心得
                  </button>
                )}
              </div>

              {filteredReviews.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 text-center border border-dashed border-slate-300 space-y-3">
                  <p className="text-slate-500 text-sm">
                    目前這個篩選條件下還沒有人留下心得，快來當第一位造福學弟妹的松高人吧！
                  </p>
                  <button
                    onClick={() =>
                      openContributeModal(
                        currentVariant ? currentVariant.id : activeCourseGroup.variants[0]?.id
                      )
                    }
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
                            <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                              {review.grade || review._variantGrade}修課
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
                                title="管理員刪除這則留言"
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
          /* ================= 視圖 A：首頁課程總覽與搜尋（同課名自動聚合為單一卡片） ================= */
          <div className="space-y-7">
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
                  彙整松山高中多元選修、加深加廣與必修課程的真實上課方式、評量比例與學長姐建議。同門課不同老師或年級可點進去自由切換查看！
                </p>

                <div className="pt-2">
                  <div className="relative max-w-2xl">
                    <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜尋課程名稱、授課老師或關鍵字（例如：程式、心理、無筆試...）"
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
                  {searchQuery || activeFilter !== '全部課程' ? (
                    <button
                      onClick={() => {
                        setSearchQuery('');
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
                          </div>
                          <span className="text-xs font-medium text-slate-500">
                            {group.grades.join(' / ')}
                          </span>
                        </div>

                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-[#1b4332] transition line-clamp-1">
                              {group.name}
                            </h3>
                            {hasMultipleOptions && (
                              <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                可選年級/老師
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
                            {hasMultipleOptions ? '選擇年級/老師 →' : '查看詳情 →'}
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

      <footer className="bg-white border-t border-slate-200/80 py-6 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#1b4332]">課課相傳</span>
            <span>｜臺北市立松山高級中學 學生自主選課互助平台</span>
          </div>
          <div className="flex items-center gap-4">
            <span>免註冊・免登入・友善交流</span>
            <button
              onClick={() => {
                if (isAdmin) {
                  setIsAdmin(false);
                  showToast('已登出管理員後台', 'success');
                } else {
                  setIsAdminLoginOpen(true);
                }
              }}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-[#1b4332] transition"
            >
              {isAdmin ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isAdmin ? '登出管理員' : '管理員後台'}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* ================= 彈窗 1：免註冊分享修課心得 ================= */}
      {isContributeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">分享你的修課心得</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  免登入帳號，直接選擇課程、開課年級與授課老師就能造福學弟妹！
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
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    1. 選擇你修過的課程（含開課年級） *
                  </label>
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
                </div>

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

      {/* ================= 彈窗 2：新增一門松高課程（自動偵測並合併完全相同的課程） ================= */}
      {isAddCourseOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">新增松山高中課程</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  若課名、類別與年級完全相同，系統會自動合併老師名單不重複建檔！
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

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">課程類別</label>
                  <select
                    value={courseForm.category}
                    onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    <option value="多元選修">多元選修</option>
                    <option value="加深加廣">加深加廣</option>
                    <option value="校訂必修">校訂必修</option>
                    <option value="部定必修">部定必修</option>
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
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  課程簡介（選填）
                </label>
                <textarea
                  rows={3}
                  value={courseForm.description}
                  onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                  placeholder="簡單介紹這門課的大綱或上課內容..."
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
              登入後可管理學期選項、一鍵合併重複課程、編輯課程資料或刪除不當留言。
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
                  可直接修正課名，或用逗號一次補齊多位授課老師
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

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">課程類別</label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-none focus:border-[#1b4332]"
                  >
                    <option value="多元選修">多元選修</option>
                    <option value="加深加廣">加深加廣</option>
                    <option value="校訂必修">校訂必修</option>
                    <option value="部定必修">部定必修</option>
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
                <label className="block text-xs font-bold text-slate-700 mb-1.5">課程簡介</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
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

      {/* ================= 彈窗 5：管理員管理修課學期選項 ================= */}
      {isSemesterModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#1b4332]" />
                  管理修課學期選項
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  新增或移除同學「分享心得」時的學期下拉選單
                </p>
              </div>
              <button
                onClick={() => setIsSemesterModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSemesterOption} className="flex gap-2">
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
                新增學期
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              <p className="text-xs font-bold text-slate-600">目前開放選擇的學期：</p>
              <div className="flex flex-wrap gap-2">
                {semesters.map((sem) => (
                  <span
                    key={sem}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#e9f5ee] text-[#1b4332] text-xs font-bold border border-[#b7e4c7]"
                  >
                    {sem} 學期
                    <button
                      type="button"
                      onClick={() => handleRemoveSemesterOption(sem)}
                      title={`移除 ${sem}`}
                      className="text-slate-400 hover:text-rose-600 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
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
    </div>
  );
}
