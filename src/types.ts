export type MarkerPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";
export type AnnotationType = "documentation" | "pro" | "question" | "con" | "suggestion" | "critical" | "user-insight";

export interface Annotation {
  id: string;
  target: string;
  elementId?: string;
  title: string;
  body: string;
  author: string;
  date: string;
  type?: AnnotationType;
}

export interface AnnotationSettings {
  /** Whether the pins show until the viewer chooses in their profile. `true` when left out. */
  defaultVisible?: boolean;
  accentColor?: string;
  panelWidth?: number;
  panelHeight?: number;
  zIndex?: number;
  keyboardShortcut?: boolean;
  /** Whether the tour starts by itself for a viewer who has not seen it. It stays in the profile. */
  tour?: boolean;
  /** The project as a client knows it, for the tour's welcome. Left out, it says "this prototype".
   * Without a `comments.project`, also what the versions a viewer read are kept under on this origin. */
  projectName?: string;
}

export interface AnnotationLabels {
  toggleShow: string;
  toggleHide: string;
  tabCurrentPage: string;
  tabAll: string;
  searchPlaceholder: string;
  panelTitle: string;
  /** The panel's name and its button's without feedback: `comments` off. */
  panelTitleAnnotations: string;
  /** The panel enlarged over the whole frame, as Back from a thread names it. */
  overview: string;
  overviewEnlarge: string;
  overviewBack: string;
  /** What is on every page: global annotations, feedback on a whole component. */
  overviewEverywhere: string;
  /** `{done}` of `{total}` feedback is done. */
  overviewDone: string;
  /** Under an annotation: `{count}` feedback, `{open}` of it open. */
  overviewFeedback: string;
  /** The overview's two layouts of feedback. */
  overviewList: string;
  overviewBoard: string;
  overviewLayout: string;
  /** Beside the list, with no thread open. */
  overviewPick: string;
  /** A column of the board without feedback. */
  overviewNone: string;
  preview: string;
  previewOpen: string;
  previewMissing: string;
  /** The rail's button for what changed, and the pane's name. */
  changes: string;
  /** One change of a version without sections: "1 change". */
  changesOne: string;
  /** After the button's name, for a screen reader: "Changes, 3 new". */
  changesUnread: string;
  changesClose: string;
  /** On a version the viewer has not opened. */
  changesNew: string;
  changesSearch: string;
  /** A version's name: "Version 1.1.0". */
  changesVersion: string;
  /** Keep a Changelog's sections. */
  changesAdded: string;
  changesChanged: string;
  changesFixed: string;
  changesRemoved: string;
  changesDeprecated: string;
  changesSecurity: string;
  noResults: string;
  /** The rail's inspector toggle. */
  placeFeedback: string;
  /** The rail's button for the variants pane, and the pane's name. */
  variants: string;
  /** The pane's tab with the variants that change something on the current page. */
  variantsThisPage: string;
  /** The pane's tab with the variants that go for every page. */
  variantsEverywhere: string;
  /** Under the "Deze pagina" tab: what its variants are. */
  variantsThisPageHint: string;
  /** Under the "Alle pagina's" tab: what its variants are. */
  variantsEverywhereHint: string;
  /** A tab without variants. */
  variantsEmpty: string;
  /** The variants pane's close button. */
  variantsClose: string;
  /** The variants pane's button that puts every variant back to its default. */
  variantsReset: string;
  /** The variants pane's button that copies a link to the prototype in its current variants. */
  variantsCopyLink: string;
  /** Said once the link is copied. */
  variantsLinkCopied: string;
  /** After the Varianten button's name, for a screen reader: "2 aangepast". */
  variantsChanged: string;
  /** In a whole component's thread: above the comments on its instances. */
  instanceFeedback: string;
  /** The route `/`, in a comment's trail. */
  placeHome: string;
  /** On a comment written with variants off their default. Its tooltip lists them. */
  variantsApplied: string;
  /** Said to a screen reader when opening a thread changed the variants. */
  variantsAppliedSpoken: string;
  /** A `multi` with nothing chosen, as it is said and sent with feedback. */
  variantsNone: string;
  /** A switch on, or a checkbox ticked, as it is said and sent with feedback. */
  variantsOn: string;
  /** A switch off, or a checkbox cleared. */
  variantsOff: string;
  /** The rail's own name, for a screen reader. */
  rail: string;
  /*
   * A text in {braces} is a template: Orbit fills in the {count}, {name}, {label} or {title}.
   * An override may move them, and leave out what it does not need.
   */
  /** After the rail's panel button, for a screen reader: "{count} op deze pagina". */
  onThisPage: string;
  /** The panel's two views. */
  viewAnnotations: string;
  viewFeedback: string;
  /** The close button of the panel, and of a popover. */
  closePanel: string;
  close: string;
  searchFeedbackPlaceholder: string;
  feedbackLoading: string;
  feedbackError: string;
  feedbackEmpty: string;
  commentsLoading: string;
  commentsError: string;
  commentsEmpty: string;
  /** A feedback card's button: "Feedback van {name}". */
  feedbackFrom: string;
  /** The same, in the panel, for feedback on an element: "Feedback van {name} op {label}". */
  feedbackFromOn: string;
  /** The admin's reply under a comment. */
  reply: string;
  /** A comment's status, as shown on its pill and in the filters. */
  status: Record<CommentStatus, string>;
  /** An annotation marker: "Annotatie: {title}". */
  annotationMarker: string;
  /** One that hangs on no element, parked top left. */
  annotationMarkerUnplaced: string;
  /** Added to a marker's name when its thread has something unread: "nieuwe reacties". */
  markerUnseen: string;
  /** A feedback marker: "{count} open feedback". */
  feedbackOpen: string;
  /** One with nothing open: "{count} feedback, alles opgelost". */
  feedbackAllResolved: string;
  /** The list a stack of pins opens, and the way back to it: "Op deze plek". */
  stackTitle: string;
  /** A stack of pins: "{count} op deze plek: {names}". */
  stackMarker: string;
  /** Said when the inspector starts. */
  inspectorActive: string;
  /** The comment form. */
  formName: string;
  formComment: string;
  formCommentPlaceholder: string;
  formSubmit: string;
  formSubmitting: string;
  formError: string;
  formCount: string;
  formTooLong: string;
  /** Tooltip on the rail's feedback button while the inspector is on. */
  inspectorStop: string;
  /** Tooltip on the rail's feedback button: its name and the shortcut. */
  placeFeedbackShortcut: string;
  /** Announced once feedback from the inspector is sent and its popover has closed. */
  feedbackPlaced: string;
  /** Deleting a comment of the viewer's own: the button, the question, its answers, the outcome. */
  commentDelete: string;
  commentDeleteConfirm: string;
  commentDeleteCancel: string;
  commentDeleteSubmit: string;
  commentDeleteError: string;
  commentDeleted: string;
  /** The dialog's text for a comment or a reply alone; the rest of its words are per kind. */
  commentDeleteBody: string;
  /** A comment with replies is a thread, and goes with all of them. */
  threadDelete: string;
  threadDeleteConfirm: string;
  threadDeleteBodyOne: string;
  threadDeleteBody: string;
  threadDeleted: string;
  replyDelete: string;
  replyDeleteConfirm: string;
  replyDeleted: string;
  /** Replying to a comment: the button, its name for a screen reader, the field, the outcome. */
  replyActionTo: string;
  replyPlaceholder: string;
  replyPlaced: string;
  /** The list of replies' name, for a screen reader. */
  repliesLabel: string;
  /** Who an old `Antwoord` is from, once it shows as a reply. */
  replyAnswerAuthor: string;
  /** After the author's name, `{agent}`: the agent it was written with. */
  replyWithAgent: string;
  /** On a card in the panel: how many replies there are, one or more. */
  replyCountOne: string;
  replyCount: string;
  replyNewOne: string;
  replyNew: string;
  /** The smiley on a comment, and the outcome for a screen reader. */
  emojiAdd: string;
  emojiAdded: string;
  emojiRemoved: string;
  emojiError: string;
  /** The viewer among the names of who gave an emoji. */
  emojiYou: string;
  commentSending: string;
  commentNotSent: string;
  commentRetry: string;
  feedbackFailed: string;
  sendFailureOffline: string;
  sendFailureNetwork: string;
  sendFailureTimeout: string;
  sendFailureSetup: string;
  sendFailureMailSubject: string;
  sendFailureTooLarge: string;
  sendFailureBusy: string;
  sendFailureServer: string;
  toastsLabel: string;
  /** The inspector's comment bubble, for a screen reader: "Feedback op {label}". */
  formOn: string;
  /** The bubble's scope choice, for an element inside a component: what the feedback is on. */
  scopeLabel: string;
  scopeInstance: string;
  /** Also before a component's name for a screen reader. */
  scopeComponent: string;
  /** The scope choice's tooltips, under its name: what feedback on {name} or on this one means. */
  scopeComponentHint: string;
  scopeInstanceHint: string;
  /** "Component: {name}", for a screen reader: the component a comment or the popover is about. */
  componentNamed: string;
  /** The rail's button for the profile with no name set, and its name with one: "Jij: {name}". */
  profile: string;
  /** The profile without feedback: no name, only settings. */
  settings: string;
  settingsClose: string;
  profileNamed: string;
  /** The profile pane's title. */
  profileTitle: string;
  profileClose: string;
  /** The profile's name field, before there is a name. */
  profileNamePlaceholder: string;
  /** Under the name field: what the name is for. */
  profileNameHint: string;
  profileLanguage: string;
  /** The back button of a thread opened in the panel, for a screen reader: "Terug naar {view}". */
  threadBack: string;
  /** The profile's switch for the pins on the page: annotations and feedback. */
  profileMarkers: string;
  /** The same without feedback. */
  profileMarkersAnnotations: string;
  /** Under it, before the keys of its shortcut. */
  profileMarkersHint: string;
  /** The profile's button that plays the tour again. */
  profileTour: string;
  /** The profile's switch for the pins of resolved feedback. */
  profileResolved: string;
  /** A relative time: just now, then minutes, hours and days as a suffix ("5m", "3u", "2d"). */
  timeNow: string;
  timeMinutes: string;
  timeHours: string;
  timeDays: string;
  /** The tour. Its titles are the names of the buttons it points at, where it can. */
  tourWelcomeTitle: string;
  /** With `settings.projectName`. */
  tourWelcomeTitleNamed: string;
  tourWelcomeBody: string;
  /** Without comments: nothing to share, and no name to set. */
  tourWelcomeBodyAnnotations: string;
  tourStart: string;
  tourSkip: string;
  tourNext: string;
  tourBack: string;
  tourDone: string;
  /** Where the viewer is in the tour: "{current} van {total}". */
  tourProgress: string;
  tourPinsTitle: string;
  tourPinsBody: string;
  /** Without comments: only the annotation's pin is there. */
  tourPinsBodyAnnotations: string;
  tourFeedbackBody: string;
  /** Under the text, quieter: that practice stays in the browser. */
  tourFeedbackNote: string;
  tourPanelBody: string;
  tourPanelBodyAnnotations: string;
  tourChangesBody: string;
  tourVariantsBody: string;
  /** The same without feedback. */
  tourVariantsBodyAnnotations: string;
  tourProfileBody: string;
  /** The same without feedback: there is no name to change. */
  tourProfileBodyAnnotations: string;
  /** The sample annotation and feedback the tour shows. */
  tourSampleAuthor: string;
  tourSampleTitle: string;
  tourSampleBody: string;
  tourSampleQuestion: string;
  tourSampleComment: string;
  tourSampleAnswer: string;
}

/** The languages Orbit speaks: its own interface, not the project's content. */
export type OrbitLanguage = "nl" | "en";

export type TourStepId = "welcome" | "pins" | "feedback" | "panel" | "variants" | "changes" | "profile";

/** Why a comment didn't go out, in words the viewer can act on. */
export type SendFailure = "offline" | "network" | "timeout" | "setup" | "tooLarge" | "busy" | "server";

/** Who is looking: their name for feedback, and the language they chose. Kept in localStorage. */
export interface OrbitViewer {
  name: string;
  /** Null until they choose: the project's `language` then. */
  language: OrbitLanguage | null;
  /** Whether the pins show on the page. Null until they choose: the project's `defaultVisible` then. */
  showMarkers: boolean | null;
  /** Whether feedback that is all resolved keeps its pin. Null until they choose: shown then. */
  showResolved: boolean | null;
  /** Whether they finished or skipped the tour. */
  tourSeen: boolean;
}

/** One option of a `choice` or a `multi`. */
export interface OrbitVariantOption {
  id: string;
  label: string;
  /** Shown, but not to be picked: an option the prototype does not have yet. */
  disabled?: boolean;
}

/** What every variant has: a name, where it shows, and an optional line of explanation. */
interface OrbitVariantBase {
  id: string;
  title: string;
  /** A line under the title: what the variant changes, or why. */
  hint?: string;
  /** The routes it changes something on: it shows under "Deze pagina" there. Left out, it shows under "Alle pagina's". */
  pages?: (route: string) => boolean;
}

/**
 * How a `choice` is drawn. `segments`: the options side by side on Radial's pill. `radios`: a
 * list, one option a row. `select`: a native select. Left out, Orbit picks: segments while every
 * option fits its share of the pill, a list when one does not, a select from 7 options.
 */
export type OrbitChoiceDisplay = "segments" | "radios" | "select";

/** One of a few options. */
export interface OrbitChoiceVariant extends OrbitVariantBase {
  type: "choice";
  options: readonly OrbitVariantOption[];
  value: string;
  onChange: (value: string) => void;
  /** The value the prototype starts in. Given, "Standaard herstellen" can go back to it. */
  defaultValue?: string;
  display?: OrbitChoiceDisplay;
}

/** Any number of options at once, as checkboxes. */
export interface OrbitMultiVariant extends OrbitVariantBase {
  type: "multi";
  options: readonly OrbitVariantOption[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  defaultValue?: readonly string[];
}

/** On or off, as a switch. */
export interface OrbitSwitchVariant extends OrbitVariantBase {
  type: "switch";
  value: boolean;
  onChange: (value: boolean) => void;
  defaultValue?: boolean;
}

/** A number in a range, as a slider: how many rows, how long a name. */
export interface OrbitRangeVariant extends OrbitVariantBase {
  type: "range";
  min: number;
  max: number;
  /** 1 when left out. */
  step?: number;
  value: number;
  onChange: (value: number) => void;
  defaultValue?: number;
  /** The value as it is read beside the slider and in feedback: `(n) => `${n} berichten``. */
  format?: (value: number) => string;
}

/** Something the prototype does rather than a state it is in: show a toast, simulate an error. */
export interface OrbitActionVariant extends OrbitVariantBase {
  type: "action";
  /** The button's text. The title when left out. */
  label?: string;
  /** May return a promise: the button waits for it. */
  onRun: () => void | Promise<void>;
}

/** What a demo switches that is not part of the product: a project's own variants, in the rail's pane. */
export type OrbitVariant =
  | OrbitChoiceVariant
  | OrbitMultiVariant
  | OrbitSwitchVariant
  | OrbitRangeVariant
  | OrbitActionVariant;

/** What a variant's value can be: what `useVariant` keeps, and what a link carries. */
export type OrbitVariantValue = string | boolean | number | readonly string[];

/** A section of a version: Added, Changed, …, or "" for a list right under the version. */
export interface OrbitChangeSection {
  title: string;
  /** The changes before its first group. */
  entries: string[];
  /** Its `####` headings, a page or a feature each, with the changes under them. */
  groups?: { title: string; entries: string[] }[];
}

/** One released version out of a project's CHANGELOG.md: `parseChangelog()`, `readChangelog()`. */
export interface OrbitRelease {
  version: string;
  /** As the changelog has it: "2026-11-24". */
  date?: string;
  sections: OrbitChangeSection[];
}

export interface OrbitShellProps {
  children: React.ReactNode;
  /**
   * The project's variants. Left out or empty, the rail has no Varianten button: the pane is opt-in.
   */
  variants?: OrbitVariant[];
  /**
   * The project's released versions, newest first. The rail then has Changes, with the version
   * and the number of changes new to the viewer. Left out or empty, it has not.
   */
  changelog?: OrbitRelease[];
  /**
   * `true` (the default): the app sits in a frame above the rail, as if on top of it, and scrolls in
   * the frame. `false`: the rail is laid over the foot of the window and the page scrolls as before,
   * for a site that depends on the window's scroll.
   */
  frame?: boolean;
}

/**
 * The two panels on the rail, the annotations and the feedback, and the changes: those are only a view
 * of the overview, so they need `setPanelExpanded(true)` and a `changelog` to show.
 */
export type PanelView = "annotations" | "feedback" | "changes";

export interface AnnotationContextValue {
  /**
   * Whether the pins show on the page, annotations and feedback: the viewer's choice, else
   * `defaultVisible`. Apart from the panel: it opens and closes without them.
   */
  annotationMode: boolean;
  /** Shows or hides the pins, and keeps that as the viewer's choice. */
  setAnnotationMode: (value: boolean) => void;
  panelOpen: boolean;
  /** What `panelOpen` is about: one at a time. */
  panelView: PanelView;
  /**
   * Opening a panel stops the inspector: the two are never on together. Without a view it is the
   * annotations, or the feedback in a project that has none.
   */
  setPanelOpen: (value: boolean, view?: PanelView) => void;
  /** The open panel is enlarged over the whole frame: the overview. Closing it ends that too. */
  panelExpanded: boolean;
  setPanelExpanded: (value: boolean) => void;
  /** The overview covers the page, or is still on its way off it: nothing on the page can be pointed at. */
  pageCovered: boolean;
  /** The overview says it is there: it goes with the shell, on a route without one. */
  setOverviewMounted: (value: boolean) => void;
  activeAnnotationId: string | null;
  setActiveAnnotationId: (id: string | null) => void;
  /**
   * The pins that share a spot are one stack. The ids in the one that shows its list, or whose thread
   * was picked from it; null without. `setActiveAnnotationId(null)` closes it too.
   */
  openStack: readonly string[] | null;
  /** Shows a stack's list, also back from one of its threads. */
  showStack: (ids: readonly string[]) => void;
  /** The threads whose pin is in a stack, and that have none of their own. */
  stackedIds: ReadonlySet<string>;
  setStackedIds: (ids: readonly string[]) => void;
  hoveredAnnotationId: string | null;
  setHoveredAnnotationId: (id: string | null) => void;
  inspectorActive: boolean;
  /** Starting the inspector closes the panel. */
  setInspectorActive: (value: boolean) => void;
  currentAnnotations: Annotation[];
  allAnnotations: Annotation[];
  pushContext: (context: string) => void;
  popContext: () => void;
  labels: AnnotationLabels;
  settings: Required<AnnotationSettings>;
  commentsConfig: CommentsConfig | null;
  /** The project's id, `comments.project`, also with feedback off. Empty without `comments`. */
  project: string;
  /** The project's comments. Not the replies to them, so whatever counts this counts feedback. */
  allComments: Comment[];
  /** The replies, on any comment. Empty unless `comments.replies` is on. */
  allReplies: Comment[];
  /** How many replies go when this comment is deleted, also those `comments.replies: false` hides. */
  replyCount: (commentId: string) => number;
  /** The emoji on a comment, the viewer's own clicks included before the API has them. */
  emojiOf: (comment: Comment) => CommentEmoji[];
  /** The `by` of the viewer's own emoji. */
  emojiId: string;
  /** Gives or takes back the viewer's emoji: there at once, and gone again if it throws. */
  setEmoji: (commentId: string, emoji: string, on: boolean) => Promise<void>;
  /** Replies the viewer has not read yet, not their own. Empty unless `comments.replies` is on. */
  unseenReplyIds: Set<string>;
  /** What was typed in a thread and not sent, by composer. Kept until the page is left. */
  getDraft: (key: string) => string;
  setDraft: (key: string, text: string) => void;
  commentsLoading: boolean;
  commentsError: string | null;
  /** Fetches the project's comments now, outside the 30-second poll. */
  refreshComments: () => Promise<void>;
  /** Threads with a comment or an answer the viewer has not read yet (not their own). */
  unseenAnnotationIds: Set<string>;
  /** Everything in this thread now counts as read. Called while a thread is open. */
  markSeen: (threadId: string) => void;
  /**
   * The thread a comment or a reply is in, the id its pin and `activeAnnotationId` go by. With
   * `comments.replies` on each comment is a thread of its own; off, everything on an element is one.
   * Feedback on an annotation is also in that annotation's thread, by the annotation's id. It stays
   * the same when a comment just sent gets its real id.
   */
  threadIdOf: (comment: Comment) => string;
  /** The id a comment began with here: once sent, it has the API's. */
  firstIdOf: (id: string) => string;
  /** Says something to a screen reader, also when what it is about has just left the page. */
  announce: (text: string) => void;
  /** Whether this browser wrote the comment, and kept the token to delete it. */
  isOwnComment: (id: string) => boolean;
  /** Keeps the token the API returned with a new comment. */
  rememberOwnComment: (id: string, token: string) => void;
  /**
   * Puts a comment on the page at once and runs `deliver` behind it. A failure stays in
   * `allComments` as `delivery: "failed"`, for `retryComment` or `discardComment`.
   */
  sendFeedback: (
    comment: Pick<
      Comment,
      "annotationId" | "auteur" | "comment" | "label" | "component" | "varianten" | "parentId" | "pagina"
    >,
    deliver: () => Promise<{ id: string } | null>
  ) => void;
  retryComment: (id: string) => void;
  /** The toast of a failed comment has gone. It leaves the page; the panel still has it. */
  settleFailedComment: (id: string) => void;
  discardComment: (id: string) => void;
  /**
   * Deletes a comment of the viewer's own, with every reply to it; throws when the API refuses.
   * `onAccepted` runs once it didn't, just before it leaves the page.
   */
  deleteComment: (id: string, onAccepted?: () => void) => Promise<void>;
  /** Comments deleted on this page, left out until the API's list no longer has them. */
  deletedCommentIds: Set<string>;
  currentRoute: string;
  registeredMarkerIds: Set<string>;
  /** The components (`data-orbit-component`) on the page now: their feedback shows here. */
  componentsOnPage: Set<string>;
  registerMarkerId: (id: string) => void;
  unregisterMarkerId: (id: string) => void;
  /** Called by `OrbitShell` with its variants, so feedback can say which ones it was given in. */
  registerVariants: (variants: OrbitVariant[] | undefined) => void;
  /** The variants on the current page and their values, a line each, as sent with feedback. */
  describeVariants: () => string;
  /** The thread open in the panel, whose variants apply as a pin's do. Null when it closes. */
  setPanelThreadId: (id: string | null) => void;
  /** Goes up each time opening a thread changed a variant: the page may have changed under it. */
  threadVariantsApplied: number;
  /** Opens a thread on its pin. With `pagina`, on that page: it stays open through the route change. */
  openThreadOnPage: (id: string, pagina?: string) => void;
  /** The language Orbit is in: the viewer's choice, else the project's. */
  language: OrbitLanguage;
  viewer: OrbitViewer;
  setViewerName: (name: string) => void;
  setViewerLanguage: (language: OrbitLanguage) => void;
  setViewerShowMarkers: (show: boolean) => void;
  /** Feedback with everything resolved keeps its pin (dimmed): the viewer's choice, else yes. */
  showResolvedPins: boolean;
  setViewerShowResolved: (show: boolean) => void;
  /** The tour's step, null without a tour. While there is one, the context holds samples. */
  tourStep: TourStepId | null;
  setTourStep: (step: TourStepId) => void;
  /** Closes everything Orbit has open and starts at the welcome card. */
  startTour: () => void;
  /** Finished or skipped: the real data is back, and the tour won't start by itself again. */
  endTour: () => void;
  /** The shell went while the tour ran: the real data is back, and the tour still counts as unseen. */
  abandonTour: () => void;
  /** How many practice comments the viewer sent. Only the count: they're kept nowhere. */
  tourPractised: number;
  addTourComment: (
    comment: Pick<Comment, "annotationId" | "auteur" | "comment" | "label" | "component" | "parentId">
  ) => void;
}

export interface AnnotationProviderProps {
  annotations: Annotation[];
  currentRoute?: string;
  settings?: AnnotationSettings;
  /**
   * Overrides of Orbit's texts. Flat, they go for every language; keyed by language
   * (`{ nl: {…}, en: {…} }`), each follows the viewer's switch.
   */
  labels?: Partial<AnnotationLabels> | Partial<Record<OrbitLanguage, Partial<AnnotationLabels>>>;
  /** The language Orbit starts in, until the viewer picks one. `"nl"` when left out. */
  language?: OrbitLanguage;
  comments?: CommentsConfig;
  children: React.ReactNode;
}

/** Every status in Notion, in the order feedback goes through them. */
export type CommentStatus = "Open" | "In behandeling" | "In review" | "Opgelost" | "Afgewezen";

/** One emoji of one viewer on a comment. */
export interface CommentEmoji {
  emoji: string;
  /** Who, as they were called then. */
  name: string;
  /** The browser it came from: an id the API makes, so a name nobody owns can't take it away. */
  by: string;
}

export interface Comment {
  id: string;
  /** A reply: the comment, or the reply, it answers. Its own `status` says nothing. */
  parentId?: string;
  auteur: string;
  comment: string;
  status: CommentStatus;
  antwoord: string | null;
  aangemaakt: string;
  pagina?: string;
  label?: string;
  annotationId?: string;
  /**
   * The variants the feedback was given in, a line each: "Rol: Administratie (orbit.rol=admin)".
   * `parseVariantLines()` reads them; opening the thread applies them.
   */
  varianten?: string;
  /**
   * Given on a component rather than one element: its name, from `data-orbit-component`. Such a
   * comment shows on every page the component is on, and `annotationId` is the component's selector.
   */
  component?: string;
  /** The agent that wrote it with `auteur`, who approved it: "Claude". Only the automation sets it. */
  agent?: string;
  /** Emoji given to it, with `comments.emoji` on. */
  emoji?: CommentEmoji[];
  /** Only in the browser that wrote it, until the API's list has it. */
  delivery?: "sending" | "sent" | "failed";
  /** Why, with `delivery: "failed"`. */
  deliveryFailure?: SendFailure;
  /** Failed, and its toast has gone: `hasPin()` takes its pin away. */
  deliveryToastGone?: boolean;
}

/**
 * Size and style for the render, in the shape html-to-image and modern-screenshot take: pass
 * them along. They lay the app's scroll container out at its full height, since a copy of the
 * DOM forgets where it was scrolled; Orbit cuts out what the viewer saw.
 */
export interface ScreenshotOptions {
  width: number;
  height: number;
  style: Record<string, string>;
}

/**
 * A renderer of a project's own, in place of the html-to-image Orbit bundles. Renders `target`
 * with `options` as an image: a canvas, an image `Blob` or a data URL, at any pixel ratio.
 * Orbit's interface is hidden while it runs; Orbit crops the result to what the viewer saw and
 * outlines `element`. `null` sends the feedback without a screenshot.
 */
export type ScreenshotCapture = (context: {
  target: HTMLElement;
  options: ScreenshotOptions;
  element: HTMLElement | null;
}) => Promise<HTMLCanvasElement | Blob | string | null>;

export interface CommentsConfig {
  enabled: boolean;
  apiBase: string;
  project: string;
  /**
   * A screenshot with every new comment, the element outlined. On by default, rendered with
   * the html-to-image Orbit bundles; `false` sends none; a function renders it the project's way.
   */
  screenshot?: boolean | ScreenshotCapture;
  /**
   * Lets everyone reply to a comment, and to a reply. Off by default: it needs the relation
   * `Reactie op` in the Notion database, and without it a reply is refused.
   */
  replies?: boolean;
  /**
   * Lets everyone give a comment or a reply an emoji. Off by default: it needs the text column
   * `Emoji` in the Notion database, and an API that takes PATCH.
   */
  emoji?: boolean;
}

export interface AnnotationConfig {
  project: string;
  annotations: Annotation[];
  settings?: AnnotationSettings;
  comments?: CommentsConfig;
}
