const AcademicSession = require('../models/AcademicSession');
const Course = require('../models/Course');
const { ensureHandbookCourses } = require('../services/handbookCourses');
const { appCache } = require('../utils/cache');
const COURSE_LEVELS = ['100L', '200L', '300L', '400L', '500L', '600L'];
const {
  DEPARTMENTS,
  SEMESTERS,
  ELIGIBLE_LEVELS,
  isValidCourseCode,
  isValidAcademicSession,
  isValidDepartmentCode,
  isValidSemester,
  isValidLevel
} = require('@pharmalink/shared');

/**
 * List all UNILAG Faculty of Pharmacy Departments
 * GET /api/academic/departments
 */
async function getDepartments(req, res, next) {
  try {
    const rawLevel = String(req.query.level || '').trim();
    const rawSemester = String(req.query.semester || '').trim();
    const levelFilter = rawLevel && (isValidLevel(rawLevel) || COURSE_LEVELS.includes(rawLevel)) ? rawLevel : '';
    const semesterFilter = rawSemester && isValidSemester(rawSemester) ? rawSemester : '';
    const cacheKey = `academic:departments:${levelFilter || 'all'}:${semesterFilter || 'all'}`;

    const cached = appCache.get(cacheKey);
    if (cached && process.env.NODE_ENV !== 'test') {
      return res.status(200).json({ success: true, departments: cached });
    }
    await ensureHandbookCourses();

    const query = { isActive: true };
    if (levelFilter) query.level = levelFilter;
    if (semesterFilter) query.semester = semesterFilter;

    const activeCourses = await Course.find(query).select('code department');
    const seenCodes = new Set();
    const countMap = {};
    for (const c of activeCourses) {
      const codeKey = String(c.code || '').trim().toUpperCase();
      if (!codeKey || seenCodes.has(codeKey)) continue;
      seenCodes.add(codeKey);
      const deptKey = String(c.department || '').trim().toUpperCase();
      countMap[deptKey] = (countMap[deptKey] || 0) + 1;
    }

    const enrichedDepartments = DEPARTMENTS.map((dept) => ({
      ...dept,
      courseCount: countMap[dept.code] || 0
    }));

    if (process.env.NODE_ENV !== 'test') {
      appCache.set(cacheKey, enrichedDepartments, 30 * 1000);
    }

    return res.status(200).json({
      success: true,
      departments: enrichedDepartments
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List Academic Sessions
 * GET /api/academic/sessions
 */
async function getAcademicSessions(req, res, next) {
  try {
    const sessions = await AcademicSession.find().sort({ name: -1 });
    return res.status(200).json({
      success: true,
      sessions
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get Current Active Academic Session & Semester
 * GET /api/academic/sessions/current
 */
async function getCurrentAcademicSession(req, res, next) {
  try {
    let currentSession = await AcademicSession.findOne({ isCurrent: true });

    if (!currentSession) {
      // Fallback to most recent session or default
      currentSession = await AcademicSession.findOne().sort({ name: -1 });
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth(); // 0-indexed (0=Jan, 9=Oct)
    const fallbackSessionName = month >= 9 ? `${year}/${year + 1}` : `${year - 1}/${year}`;

    return res.status(200).json({
      success: true,
      session: currentSession || {
        name: fallbackSessionName,
        currentSemester: 'First Semester',
        isCurrent: true
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create an Academic Session (Admin)
 * POST /api/academic/sessions
 */
async function createAcademicSession(req, res, next) {
  try {
    const { name, currentSemester = 'First Semester', isCurrent = false, startDate, endDate } = req.body;

    if (!name || !isValidAcademicSession(name)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid session format. Must be YYYY/YYYY (e.g., 2024/2025).'
      });
    }
    const [startYear, endYear] = name.trim().split('/').map(Number);
    if (endYear !== startYear + 1) {
      return res.status(400).json({
        success: false,
        message: 'Academic session years must be consecutive (e.g., 2025/2026).'
      });
    }

    if (!isValidSemester(currentSemester)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid semester. Must be First Semester or Second Semester.'
      });
    }

    const existing = await AcademicSession.findOne({ name: name.trim() });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Academic session ${name} already exists.`
      });
    }

    if (Boolean(isCurrent)) {
      const prevCurrent = await AcademicSession.find({ isCurrent: true });
      await Promise.all(
        prevCurrent.map((s) => {
          s.isCurrent = false;
          return s.save();
        })
      );
    }

    const session = new AcademicSession({
      name: name.trim(),
      currentSemester,
      isCurrent: Boolean(isCurrent),
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      createdBy: req.user._id
    });

    await session.save();

    return res.status(201).json({
      success: true,
      message: `Academic session ${session.name} created successfully.`,
      session
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Set an Academic Session as Current (Admin)
 * PATCH /api/academic/sessions/:id/set-current
 */
async function setCurrentAcademicSession(req, res, next) {
  try {
    const { id } = req.params;
    const { currentSemester } = req.body;

    const session = await AcademicSession.findById(id);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Academic session not found.'
      });
    }

    if (currentSemester !== undefined && currentSemester !== '' && !isValidSemester(currentSemester)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid semester. Must be "First Semester" or "Second Semester".'
      });
    }

    const prevCurrent = await AcademicSession.find({ isCurrent: true });
    await Promise.all(
      prevCurrent
        .filter((s) => String(s._id) !== String(session._id))
        .map((s) => {
          s.isCurrent = false;
          return s.save();
        })
    );

    session.isCurrent = true;
    if (currentSemester && isValidSemester(currentSemester)) {
      session.currentSemester = currentSemester;
    }

    await session.save();

    return res.status(200).json({
      success: true,
      message: `Academic session ${session.name} is now the active current session.`,
      session
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List Courses with Filters (Level, Department, Semester, Search)
 * GET /api/academic/courses
 */
async function getCourses(req, res, next) {
  try {
    await ensureHandbookCourses();
    const { level, department, semester, search, activeOnly = 'true' } = req.query;

    const query = {};

    if (activeOnly === 'true') {
      query.isActive = true;
    }

    if (level && (isValidLevel(level) || COURSE_LEVELS.includes(level))) {
      query.level = level;
    }

    if (department && isValidDepartmentCode(department)) {
      query.department = department.toUpperCase();
    }

    if (semester && isValidSemester(semester)) {
      query.semester = semester;
    }

    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim().slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { code: { $regex: term, $options: 'i' } },
        { title: { $regex: term, $options: 'i' } }
      ];
    }

    const rawCourses = await Course.find(query)
      .sort({ level: 1, department: 1, code: 1 });

    const seen = new Set();
    const courses = rawCourses.filter((course) => {
      const key = String(course.code || '').trim().toUpperCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return res.status(200).json({
      success: true,
      count: courses.length,
      courses
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get Course by ID
 * GET /api/academic/courses/:id
 */
async function getCourseById(req, res, next) {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.'
      });
    }

    const deptInfo = DEPARTMENTS.find((d) => d.code === course.department);

    return res.status(200).json({
      success: true,
      course: {
        ...course.toObject(),
        departmentName: deptInfo ? deptInfo.name : course.department
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a new Course (Admin)
 * POST /api/academic/courses
 */
async function createCourse(req, res, next) {
  try {
    const { code, title, department, level, semester, units, description } = req.body;

    if (!code || !isValidCourseCode(code)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course code format (e.g. PCH 301, PCT-CM 203, LAG-PHM 202, or CHM-CM101).'
      });
    }

    if (!title || typeof title !== 'string' || title.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Course title must be at least 3 characters long.'
      });
    }

    if (!department || !isValidDepartmentCode(department)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department code. Must be one of CPH, PCH, PCT, PCG, PHM, PCL, SAP, or GEN.'
      });
    }

    if (!level || (!isValidLevel(level) && !COURSE_LEVELS.includes(level))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid academic level. Must be 100L, 200L, 300L, 400L, 500L, or 600L.'
      });
    }

    if (!semester || !isValidSemester(semester)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid semester. Must be First Semester or Second Semester.'
      });
    }

    const unitsNum = parseInt(units, 10);
    if (isNaN(unitsNum) || unitsNum < 1 || unitsNum > 6) {
      return res.status(400).json({
        success: false,
        message: 'Course units must be a number between 1 and 6.'
      });
    }

    // Check duplicate code (normalized so "PCH301" and "PCH 301" match)
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, ' ');
    const compactCode = cleanCode.replace(/[\s-]+/g, '');
    const allCourses = await Course.find({}).select('code');
    const existing = allCourses.find(
      (c) => String(c.code || '').trim().toUpperCase().replace(/[\s-]+/g, '') === compactCode
    );
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Course with code ${cleanCode} already exists.`
      });
    }

    const course = await Course.create({
      code: cleanCode,
      title: title.trim(),
      department: department.trim().toUpperCase(),
      level,
      semester,
      units: unitsNum,
      description: description ? description.trim() : '',
      isActive: true,
      createdBy: req.user._id
    });
    appCache.delByPrefix('academic:');

    return res.status(201).json({
      success: true,
      message: `Course ${course.code}: ${course.title} registered successfully.`,
      course
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update Course (Admin)
 * PATCH /api/academic/courses/:id
 */
async function updateCourse(req, res, next) {
  try {
    const { id } = req.params;
    const { title, units, description, semester, isActive } = req.body;

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.'
      });
    }

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length < 3) {
        return res.status(400).json({ success: false, message: 'Course title must be at least 3 characters long.' });
      }
      course.title = title.trim();
    }

    if (units !== undefined) {
      const unitsNum = parseInt(units, 10);
      if (Number.isNaN(unitsNum) || unitsNum < 1 || unitsNum > 6) {
        return res.status(400).json({ success: false, message: 'Course units must be between 1 and 6.' });
      }
      course.units = unitsNum;
    }

    if (description !== undefined) {
      course.description = typeof description === 'string' ? description.trim() : '';
    }

    if (semester !== undefined) {
      if (!isValidSemester(semester)) {
        return res.status(400).json({ success: false, message: 'Invalid academic semester.' });
      }
      course.semester = semester;
    }

    if (isActive !== undefined) {
      course.isActive = Boolean(isActive);
    }

    await course.save();
    appCache.delByPrefix('academic:');

    return res.status(200).json({
      success: true,
      message: `Course ${course.code} updated successfully.`,
      course
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Deactivate / Delete Course (Admin)
 * DELETE /api/academic/courses/:id
 */
async function deleteCourse(req, res, next) {
  try {
    const { id } = req.params;
    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.'
      });
    }

    await Course.findByIdAndDelete(id);
    appCache.delByPrefix('academic:');

    return res.status(200).json({
      success: true,
      message: `Course ${course.code} has been deleted.`
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDepartments,
  getAcademicSessions,
  getCurrentAcademicSession,
  createAcademicSession,
  setCurrentAcademicSession,
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse
};
