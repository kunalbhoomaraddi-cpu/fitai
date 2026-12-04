import { api, fetchBlobUrl } from './api'
import type { AIStatus, Achievement, AdaptiveEstimate, Break, BuddyOverview, FastingOverview, GroceryResult, ProteinGapResult, BreakKind, MealTextResult, SwapOption, WaterDay, WeeklyRecap, Challenge, ChatMessage, CatalogueExercise, DietPlan, ExerciseKind, HealthMeasure, HealthMeasureDetail, MeasurePreset, MeasureRange, MuscleMapData, Routine, TrainingWeek, RepeatFood, MacroPlan, ProgressReport, BuddyChallenge, ChallengeMetric, PatternsResult, WeekPlan, FoodEntry, FoodResult, Lift, MealPhotoResult, MealType, Profile, RecentFood, SavedMeal, User, WorkoutPlan, WorkoutSession } from '../types'

export type Verification = { delivery: 'email' | 'console' | 'failed' | 'none'; error?: string; expires_in_minutes?: number; resend_in_seconds?: number }
type Token = { access_token: string; user: User; verification?: Verification | null }
export type OtpChallenge = { otp_required: true; otp_token: string; delivery: 'email' | 'console'; email_masked: string; expires_in_minutes: number; resend_in_seconds: number }

export const authApi = {
  login: (email: string, password: string) => api.post<Token | OtpChallenge>('/auth/login', { email, password }),
  loginVerify: (otp_token: string, code: string) => api.post<Token>('/auth/login/verify', { otp_token, code }),
  loginResend: (otp_token: string) => api.post<{ delivery: string; resend_in_seconds: number }>('/auth/login/resend', { otp_token }),
  register: (full_name: string, email: string, password: string) => api.post<Token>('/auth/register', { full_name, email, password, accept_terms: true }),
  consent: () => api.post<User>('/auth/consent'),
  demo: () => api.post<Token>('/auth/demo'),
  me: () => api.get<User>('/auth/me'),
  verifyEmail: (code: string) => api.post<User>('/auth/verify-email', { code }),
  resendCode: () => api.post<Verification>('/auth/resend-code'),
  logout: () => api.post<void>('/auth/logout'),
  forgotPassword: (email: string) => api.post<ResetChallenge>('/auth/forgot-password', { email }),
  forgotResend: (reset_token: string) => api.post<{ delivery: string; resend_in_seconds: number }>('/auth/forgot-password/resend', { reset_token }),
  resetPassword: (reset_token: string, code: string, new_password: string) => api.post<{ detail: string }>('/auth/reset-password', { reset_token, code, new_password }),
}
export type ResetChallenge = { detail: string; reset_token: string; delivery: 'email' | 'console'; expires_in_minutes: number; resend_in_seconds: number }
export const profileApi = {
  get: () => api.get<Profile | null>('/profile'),
  save: (p: Partial<Profile>) => api.put<Profile>('/profile', p),
  targets: () => api.get<any>('/profile/targets'),
  calculate: (b: any) => api.post<any>('/profile/calculate', b),
  adaptive: () => api.get<AdaptiveEstimate>('/profile/adaptive'),
  setAdaptive: (enabled: boolean) => api.put<any>('/profile/adaptive', { enabled }),
  breaks: () => api.get<{ active: Break | null; upcoming: Break[] }>('/profile/breaks'),
  addBreak: (kind: BreakKind, start_on: string, end_on: string, note?: string) => api.post<Break>('/profile/breaks', { kind, start_on, end_on, note: note || null }),
  endBreak: (id: number) => api.post<{ detail: string }>(`/profile/breaks/${id}/end`),
  setMacros: (plan: MacroPlan) => api.put<any>('/profile/macros', plan),
}
export const dashboardApi = { get: (refresh = false) => api.get<any>(`/dashboard${refresh ? '?refresh_recommendation=true' : ''}`) }
export const coachApi = {
  status: () => api.get<AIStatus>('/coach/status'),
  suggestions: () => api.get<string[]>('/coach/suggestions'),
  conversations: () => api.get<{ id: number; title: string; updated_at: string; message_count: number }[]>('/coach/conversations'),
  conversation: (id: number) => api.get<{ id: number; title: string; messages: ChatMessage[] }>(`/coach/conversations/${id}`),
  remove: (id: number) => api.del<void>(`/coach/conversations/${id}`),
  save: (title: string, content: string, category = 'general') => api.post<{ id: number }>('/coach/save', { title, content, category }),
  chat: (message: string, conversation_id?: number | null) =>
    api.post<{ conversation_id: number; title: string; user_message: ChatMessage; message: ChatMessage; is_real_llm: boolean; notice: string | null }>(
      '/coach/chat', { message, conversation_id: conversation_id ?? null }),
}
export const dietApi = {
  grocery: (id: number, days: number) => api.get<GroceryResult>(`/diet/plans/${id}/grocery?days=${days}`),
  generate: (b: any) => api.post<DietPlan>('/diet/generate', b),
  plans: () => api.get<DietPlan[]>('/diet/plans'),
  latest: () => api.get<DietPlan | null>('/diet/plans/latest'),
  save: (id: number) => api.post<DietPlan>(`/diet/plans/${id}/save`),
  remove: (id: number) => api.del<void>(`/diet/plans/${id}`),
  regenerateMeal: (id: number, slot: number) => api.post<DietPlan>(`/diet/plans/${id}/regenerate-meal`, { slot }),
  replaceItem: (id: number, slot: number, item_index: number) => api.post<DietPlan>(`/diet/plans/${id}/replace-item`, { slot, item_index }),
  week: (b: { style: 'variety' | 'prep'; start: 'today' | 'monday'; diet_preference?: string; food_restrictions?: string[]; meals_per_day: number; budget: string; food_preferences?: string | null }) =>
    api.post<WeekPlan>('/diet/week', b),
  latestWeek: () => api.get<WeekPlan | null>('/diet/week/latest'),
  getWeek: (id: number) => api.get<WeekPlan>(`/diet/week/${id}`),
  weekGrocery: (id: number) => api.get<GroceryResult>(`/diet/week/${id}/grocery`),
  removeWeek: (id: number) => api.del<void>(`/diet/week/${id}`),
  completeMeal: (id: number, slot: number, completed: boolean) => api.post<DietPlan>(`/diet/plans/${id}/complete-meal`, { slot, completed, log_to_tracker: true }),
}
export const workoutApi = {
  generate: (b: any) => api.post<WorkoutPlan>('/workouts/generate', b),
  plans: () => api.get<WorkoutPlan[]>('/workouts/plans'),
  active: () => api.get<WorkoutPlan | null>('/workouts/plans/active'),
  save: (id: number) => api.post<WorkoutPlan>(`/workouts/plans/${id}/save`),
  startBlock: (id: number, weeks: 4 | 6 | 8, start: 'today' | 'monday') => api.put<WorkoutPlan>(`/workouts/plans/${id}/program`, { weeks, start }),
  stopBlock: (id: number) => api.del<WorkoutPlan>(`/workouts/plans/${id}/program`),
  logTimer: (b: { name: string; seconds: number; kind: 'intervals' | 'flow'; rounds: number }) => api.post<WorkoutSession>('/workouts/sessions/timer', b),
  setDays: (id: number, training_days: string[]) => api.patch<WorkoutPlan>(`/workouts/plans/${id}/days`, { training_days }),
  remove: (id: number) => api.del<void>(`/workouts/plans/${id}`),
  start: (plan_id: number | null, day_index: number) => api.post<WorkoutSession>('/workouts/sessions/start', { plan_id, day_index }),
  startRoutine: (routine_id: number) => api.post<WorkoutSession>('/workouts/sessions/start', { routine_id }),
  startTravel: () => api.post<WorkoutSession>('/workouts/sessions/start', { travel: true }),
  alternatives: (sid: number, index: number) => api.get<SwapOption[]>(`/workouts/sessions/${sid}/alternatives?index=${index}`),
  swap: (sid: number, index: number, exercise_id: string) => api.post<WorkoutSession>(`/workouts/sessions/${sid}/swap`, { index, exercise_id }),
  activeSession: () => api.get<WorkoutSession | null>('/workouts/sessions/active'),
  updateSession: (id: number, b: any) => api.patch<WorkoutSession>(`/workouts/sessions/${id}`, b),
  history: () => api.get<WorkoutSession[]>('/workouts/sessions'),
  lifts: (weeks = 52) => api.get<Lift[]>(`/workouts/lifts?weeks=${weeks}`),
  muscles: () => api.get<MuscleMapData>('/workouts/muscles'),
  weekly: (weeks = 26) => api.get<TrainingWeek[]>(`/workouts/weekly?weeks=${weeks}`),
  stats: () => api.get<any>('/workouts/stats'),
  exerciseInfo: (name: string) => api.get<any>(`/workouts/exercise-info?name=${encodeURIComponent(name)}`),
}
export type CustomExerciseIn = { name: string; muscle: string; secondary: string[]; kind: ExerciseKind; equipment: string[]; notes?: string | null }
export type RoutineItemIn = { exercise_id: string; sets: number; reps: string; rest_seconds: number; superset_next?: boolean }
export const routineApi = {
  catalogue: () => api.get<CatalogueExercise[]>('/workouts/catalogue'),
  addExercise: (b: CustomExerciseIn) => api.post<CatalogueExercise>('/workouts/custom-exercises', b),
  editExercise: (id: number, b: CustomExerciseIn) => api.put<CatalogueExercise>(`/workouts/custom-exercises/${id}`, b),
  removeExercise: (id: number) => api.del<void>(`/workouts/custom-exercises/${id}`),
  list: () => api.get<Routine[]>('/workouts/routines'),
  create: (name: string, exercises: RoutineItemIn[]) => api.post<Routine>('/workouts/routines', { name, exercises }),
  update: (id: number, name: string, exercises: RoutineItemIn[]) => api.put<Routine>(`/workouts/routines/${id}`, { name, exercises }),
  remove: (id: number) => api.del<void>(`/workouts/routines/${id}`),
  fromSession: (session_id: number, name?: string) => api.post<Routine>('/workouts/routines/from-session', { session_id, name: name || null }),
}
export const measureApi = {
  list: () => api.get<{ measures: HealthMeasure[]; presets: MeasurePreset[] }>('/progress/measures'),
  add: (name: string, unit: string, better: string) => api.post<HealthMeasure>('/progress/measures', { name, unit, better }),
  edit: (id: number, name: string, unit: string, better: string) => api.put<HealthMeasure>(`/progress/measures/${id}`, { name, unit, better }),
  remove: (id: number) => api.del<void>(`/progress/measures/${id}`),
  detail: (id: number, range: MeasureRange) => api.get<HealthMeasureDetail>(`/progress/measures/${id}?range=${range}`),
  log: (id: number, value: number, recorded_on?: string) => api.post<HealthMeasure>(`/progress/measures/${id}/entries`, { value, recorded_on: recorded_on || null }),
  unlog: (id: number, eid: number) => api.del<void>(`/progress/measures/${id}/entries/${eid}`),
}
export const nutritionApi = {
  search: (q: string) => api.get<{ results: FoodResult[]; source: string; warning: string | null }>(`/nutrition/search?q=${encodeURIComponent(q)}`),
  day: (date?: string) => api.get<any>(`/nutrition/day${date ? `?date=${date}` : ''}`),
  gap: (date: string) => api.get<ProteinGapResult>(`/nutrition/gap?date=${date}`),
  add: (b: Partial<FoodEntry>) => api.post<FoodEntry>('/nutrition/entries', b),
  update: (id: number, b: Partial<FoodEntry>) => api.patch<FoodEntry>(`/nutrition/entries/${id}`, b),
  remove: (id: number) => api.del<void>(`/nutrition/entries/${id}`),
  history: (days = 14) => api.get<any[]>(`/nutrition/history?days=${days}`),
  recent: () => api.get<RecentFood[]>('/nutrition/recent'),
  copy: (from_date: string, to_date: string, meal: MealType) => api.post<{ copied: number }>('/nutrition/copy', { from_date, to_date, meal }),
  savedMeals: () => api.get<SavedMeal[]>('/nutrition/saved-meals'),
  saveMeal: (name: string, eaten_on: string, meal: MealType) => api.post<SavedMeal>('/nutrition/saved-meals', { name, eaten_on, meal }),
  logSavedMeal: (id: number, eaten_on: string, meal: MealType) => api.post<SavedMeal & { logged: number }>(`/nutrition/saved-meals/${id}/log`, { eaten_on, meal }),
  deleteSavedMeal: (id: number) => api.del(`/nutrition/saved-meals/${id}`),
  water: (date?: string) => api.get<WaterDay>(`/nutrition/water${date ? `?date=${date}` : ''}`),
  addWater: (ml: number) => api.post<WaterDay>('/nutrition/water', { ml }),
  barcode: (code: string) => api.get<{ found: boolean; result: FoodResult | null; warning: string | null }>(`/nutrition/barcode/${code}`),
  describe: (text: string) => api.post<MealTextResult>('/nutrition/describe', { text }),
  repeats: () => api.get<RepeatFood[]>('/nutrition/repeats'),
  addRepeat: (entry_id: number, weekdays?: number[]) => api.post<RepeatFood>('/nutrition/repeats', { entry_id, weekdays: weekdays ?? null }),
  editRepeat: (id: number, b: { weekdays?: number[]; active?: boolean }) => api.patch<RepeatFood>(`/nutrition/repeats/${id}`, b),
  stopRepeat: (id: number) => api.del<void>(`/nutrition/repeats/${id}`),
  analyzePhoto: (file: Blob) => { const f = new FormData(); f.append('file', file, 'meal.jpg'); return api.upload<MealPhotoResult>('/nutrition/photo', f) },
}
export const progressApi = {
  weights: (days = 365) => api.get<{ id: number; recorded_on: string; weight_kg: number; note: string | null }[]>(`/progress/weights?days=${days}`),
  addWeight: (b: any) => api.post<any>('/progress/weights', b),
  removeWeight: (id: number) => api.del<void>(`/progress/weights/${id}`),
  recap: (which: 'last' | 'this' = 'last') => api.get<WeeklyRecap>(`/progress/recap?which=${which}`),
  measurements: () => api.get<any[]>('/progress/measurements'),
  addMeasurement: (b: any) => api.post<any>('/progress/measurements', b),
  removeMeasurement: (id: number) => api.del<void>(`/progress/measurements/${id}`),
  setTarget: (target_weight_kg: number) => api.put<any>('/progress/target', { target_weight_kg }),
  analysis: () => api.get<any>('/progress/analysis'),
  aiAnalysis: () => api.post<any>('/progress/ai-analysis'),
  achievements: () => api.get<Achievement[]>('/progress/achievements'),
  markSeen: () => api.post<void>('/progress/achievements/seen'),
  challenges: () => api.get<Challenge[]>('/progress/challenges'),
  report: (weeks: number) => api.get<ProgressReport>(`/progress/report?weeks=${weeks}`),
  patterns: (weeks: number) => api.get<PatternsResult>(`/progress/patterns?weeks=${weeks}`),
}
export const settingsApi = {
  get: () => api.get<any>('/settings'),
  update: (b: any) => api.put<any>('/settings', b),
  password: (current_password: string, new_password: string) => api.post<{ detail: string; access_token: string }>('/settings/password', { current_password, new_password }),
  deleteAccount: () => api.del<void>('/settings/account'),
  /** Downloads everything FitAI stores about the user as a ZIP. */
  exportData: async () => {
    const url = await fetchBlobUrl('/settings/export')
    const a = document.createElement('a')
    a.href = url; a.download = `fitai-export-${new Date().toISOString().slice(0, 10)}.zip`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  },
}

export type CheckinFacts = {
  period: { start: string; end: string }; goal: string; goal_label: string; score: number
  workouts: { done: number; planned: number; minutes: number; names: string[] }
  nutrition: { days_logged: number; avg_calories: number | null; calorie_target: number; avg_protein_g: number | null; protein_target_g: number; protein_days: number }
  weight: { weigh_ins: number; avg_kg: number | null; prev_avg_kg: number | null; change_kg: number | null; latest_kg: number; target_kg: number; losing_too_fast: boolean }
  achievements: string[]; challenges: { completed: number; total: number }
}
export type Checkin = {
  id: number; week_start: string; period_start: string; period_end: string; score: number; facts: CheckinFacts
  summary: { headline: string; wins: string[]; focus: string[]; next_week: string[] }
  generated_by: string; is_ai: boolean; created_at: string; notice?: string | null
}
export const checkinApi = {
  list: () => api.get<Checkin[]>('/checkins'),
  current: () => api.get<{ week_start: string; due: boolean; checkin: Checkin | null }>('/checkins/current'),
  generate: () => api.post<Checkin>('/checkins/generate'),
  remove: (id: number) => api.del<void>(`/checkins/${id}`),
}

export type Pose = 'front' | 'side' | 'back'
export type ProgressPhoto = { id: number; taken_on: string; pose: Pose; note: string | null; weight_kg: number | null; width: number; height: number; size_bytes: number; created_at: string }
export const photoApi = {
  list: () => api.get<ProgressPhoto[]>('/photos'),
  upload: (file: Blob, pose: Pose, taken_on: string, note?: string) => {
    const f = new FormData()
    f.append('file', file, 'photo.jpg'); f.append('pose', pose); f.append('taken_on', taken_on)
    if (note) f.append('note', note)
    return api.upload<ProgressPhoto>('/photos', f)
  },
  update: (id: number, b: { pose?: Pose; note?: string | null }) => api.patch<ProgressPhoto>(`/photos/${id}`, b),
  remove: (id: number) => api.del<void>(`/photos/${id}`),
  imagePath: (id: number, size: 'thumb' | 'full') => `/photos/${id}/image?size=${size}`,
}

export const buddyApi = {
  overview: () => api.get<BuddyOverview>('/buddies'),
  join: (code: string) => api.post<BuddyOverview & { detail: string }>('/buddies/join', { code }),
  newCode: () => api.post<BuddyOverview>('/buddies/code'),
  setSharing: (sharing: boolean) => api.put<BuddyOverview>('/buddies/sharing', { sharing }),
  remove: (id: number) => api.del<void>(`/buddies/${id}`),
  nudge: (id: number) => api.post<{ detail: string }>(`/buddies/${id}/nudge`),
  nudgesSeen: () => api.post<{ detail: string }>('/buddies/nudges/seen'),
  createChallenge: (b: { metric: ChallengeMetric; weeks: number; start: 'today' | 'monday'; title?: string }) => api.post<BuddyChallenge>('/buddies/challenges', b),
  joinChallenge: (id: number) => api.post<BuddyChallenge>(`/buddies/challenges/${id}/join`),
  leaveChallenge: (id: number) => api.post<void>(`/buddies/challenges/${id}/leave`),
}

export const fastingApi = {
  overview: () => api.get<FastingOverview>('/fasting'),
  start: (target_hours: number, started_at?: string) => api.post<FastingOverview>('/fasting/start', { target_hours, started_at }),
  end: (ended_at?: string) => api.post<FastingOverview>('/fasting/end', ended_at ? { ended_at } : {}),
  edit: (id: number, b: { started_at?: string; ended_at?: string; target_hours?: number }) => api.patch<FastingOverview>(`/fasting/${id}`, b),
  remove: (id: number) => api.del<void>(`/fasting/${id}`),
}
