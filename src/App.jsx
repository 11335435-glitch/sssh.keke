// ... existing code ...
  Layers,
  GitMerge,
  Flag,
  Check,
  ChevronDown,
  RotateCcw,
  ArchiveRestore
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
// ... existing code ...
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
// ... existing code ...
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
  const [selectedCategoryTab, setSelectedCategoryTab] = useState(null); // 第二排：課程類別按鈕（多元選修/加深加廣/部定必修/校訂必修/原班選修）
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
          // 若原課程也已被刪除，自動連同原課程外殼一起重建並還原心得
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
            <button
              onClick={() => {
                // 若正在單一課程內頁，鎖定該課程；若在首頁則開放下拉選單選課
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
// ... existing code ...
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
                  <ArchiveRestore className="w-4 h-4 text-[#1b4332]" />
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
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>一鍵還原</span>
                        </button>
                        <button
                          onClick={() => handlePermanentDeleteTrash(item.id)}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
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
