/* Shared mutable application state & cross-module view/action hooks */
export var state = {
  data: [],
  searchQuery: '',
  visitorPreview: false,
  readerScale: 1,
  readerDensity: 'normal',
  readerControlsCollapsed: true,
  activeAsgn: null,       // { subjectId, assignmentId }
  asgnMcqRevealAll: false,
  activeImpSubjectId: null,
  impChapterFilter: 'ALL',
  impSelfTest: false,
  impMcqRevealAll: false,
  impRevealed: {},
  activeMcqSubjectId: null,
  mcqSetFilter: 'ALL',
  mcqChapterFilter: 'ALL',
  mcqAnswerKeyMode: false,
  mcqSelections: {},      // { [mcqId]: selectedOptionIndex }
  activeFigureTarget: null, // { kind: 'qa'|'imp', subjectId, assignmentId, itemId }
  pendingConfirm: {},     // { [key]: timeoutId }
  toastTimer: null
};

export const hooks = {
  refreshAllViews: () => {},
  renderDashboard: () => {},
  renderAssignmentModal: () => {},
  renderImpModal: () => {},
  renderMcqModal: () => {},
  openAssignmentReader: () => {},
  openImpReader: () => {},
  openMcqReader: () => {},
  openUploadModal: () => {},
  deleteSubject: () => {},
  deleteAssignment: () => {},
  deleteQaItem: () => {},
  deleteImpItem: () => {},
  deleteMcqItem: () => {},
  handleInitialUrlRoute: () => {}
};
