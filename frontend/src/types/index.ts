export type Goal = 'weight_loss' | 'muscle_gain' | 'recomposition' | 'general_fitness' | 'maintenance'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
export type Diet = 'vegetarian' | 'vegan' | 'eggetarian' | 'non_vegetarian' | 'custom'
export type Experience = 'beginner' | 'intermediate' | 'advanced'
export type Units = 'metric' | 'imperial'
export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner'
export interface MealPhotoItem {
  name: string; seen_as: string; grams: number; portion: string | null
  per_100g: { calories: number; protein_g: number; carbs_g: number; fat_g: number }
  calories: number; protein_g: number; carbs_g: number; fat_g: number
  basis: 'database' | 'ai_estimate'; source_id: string | null; servings: { label: string; grams: number }[]; confidence: number
  check_amount?: boolean
}
export interface MealPhotoResult { items: MealPhotoItem[]; totals: { calories: number; protein_g: number; carbs_g: number; fat_g: number }; is_food: boolean; note: string | null; model: string; seconds: number }

export interface User {
  id: number; email: string; full_name: string; is_demo: boolean; email_verified: boolean; onboarding_complete: boolean; ai_provider_pref: string; coach_language?: CoachLanguage; needs_consent?: boolean
}
export interface Profile {
  full_name?: string; age: number; gender: 'male' | 'female' | 'other' | null; height_cm: number
  current_weight_kg: number; target_weight_kg: number; start_weight_kg?: number; activity_level: Activity
  experience: Experience; goal: Goal; diet_preference: Diet; custom_diet: string | null; food_restrictions: string[]
  workout_days_per_week: number; workout_minutes: number; equipment: string[]; unit_system: Units
  adaptive_target?: boolean
}
export interface Macros { calories: number; protein_g: number; carbs_g: number; fat_g: number }
export interface FoodEntry {
  id: number; eaten_on: string; meal: MealType; name: string; quantity_g: number; calories: number
  protein_g: number; carbs_g: number; fat_g: number; source: string; source_id?: string | null
}
export interface FoodResult {
  id: string; name: string; brand: string | null; calories_100g: number; protein_100g: number
  carbs_100g: number; fat_100g: number; source: string; image_url: string | null
  servings?: { label: string; grams: number }[]; diet?: string; category?: string
}
export interface Achievement {
  code: string; title: string; description: string; icon: string; unlocked: boolean; unlocked_at: string | null; seen: boolean
}
export interface Challenge { id: string; title: string; progress: number; goal: number; icon: string; completed: boolean }
export interface Insight { type: string; title: string; text: string }
export interface Card {
  type: string; title: string; [k: string]: any
}
export interface ChatMessage {
  id: number; role: 'user' | 'assistant'; content: string; cards: Card[]; tools_used: string[]
  provider: string | null; created_at: string; pending?: boolean
}
export interface MealItem { name: string; grams: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; food_key: string | null }
export interface Meal {
  slot: number; label: string; meal_type: MealType; name: string; image: string; items: MealItem[]
  instructions: string; nutrition_source: string; nutrition_note: string; completed: boolean; totals: Macros
}
export interface DietPlan {
  id: number; title: string; plan_date: string | null; targets: { calorie_target: number; protein_g: number; carbs_g: number; fat_g: number }
  preferences: Record<string, any>; meals: Meal[]; totals: Macros; generated_by: string; coach_note: string | null
  is_saved: boolean; created_at: string; notice?: string | null
}
export interface Exercise {
  exercise_id: string; name: string; muscle: string; secondary: string[]; equipment: string[]; instructions: string
  image: string; sets: number; reps: string; rest_seconds: number; completed: boolean; sets_done?: number; set_log?: SetEntry[]; target?: SetTarget
  swapped_from?: string; note?: string; superset_next?: boolean; deload?: boolean; planned_sets?: number
}
export interface WorkoutDay { index: number; weekday: string; name: string; focus: string[]; duration_minutes: number; exercises: Exercise[] }
export interface WorkoutPlan {
  id: number; title: string; split: string; inputs: Record<string, any>; days: WorkoutDay[]; generated_by: string
  coach_note: string | null; is_saved: boolean; rest_days: string[]; recovery_note: string | null; created_at: string; notice?: string | null
  program?: Program | null
}
/** A 4, 6 or 8 week training block with deload weeks. */
export type ProgramPhase = 'settle' | 'build' | 'push' | 'deload'
export interface Program {
  weeks: 4 | 6 | 8; start_on: string; end_on: string; deload_weeks: number[]; status: 'upcoming' | 'active' | 'finished'
  week: number | null; starts_in: number; phase: ProgramPhase | null; title: string | null; text: string | null; deload: boolean
  next_deload_on: string | null; schedule: { week: number; start_on: string; phase: ProgramPhase; title: string }[]
}
export interface WorkoutSession {
  id: number; plan_id: number | null; name: string; started_at: string; completed_at: string | null
  duration_minutes: number | null; exercises: Exercise[]; status: string; new_achievements?: string[]
}
export interface AIStatus { active_provider: string; model: string; is_real_llm: boolean; configured: Record<string, boolean>; message: string | null }

/** One logged set during a workout: weight in kg (null for bodyweight), reps done, and whether it is ticked. */
export type SetKind = 'warmup' | 'drop' | 'failure'
export interface SetEntry { kg: number | null; reps: number | null; done: boolean; kind?: SetKind; rpe?: number }

/** A food the user logged recently, offered for one-tap re-logging. */
export interface RecentFood { name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; source: string; source_id: string | null; meal: string }

/** One session's best effort on a lift (from /workouts/lifts). */
export interface LiftPoint { date: string; value: number; label: string; kg: number | null; reps: number; volume: number; pr: boolean }
export interface Lift {
  exercise_id: string; name: string; kind: 'weighted' | 'bodyweight' | 'timed'; unit: string; metric: string
  sessions: number; last_date: string; latest: LiftPoint; best: LiftPoint; change_8w: number | null; prs: number; points: LiftPoint[]
}

/** Today's suggested weight and reps, worked out from the last time the exercise was logged (kg). */
export interface SetTarget { action: 'add_weight' | 'add_reps' | 'hold' | 'add_time' | 'harder' | 'deload'; kg: number | null; reps: number; last_kg: number | null; last_reps: number }

/** A meal the user saved to log again in one tap. */
export interface SavedMeal { id: number; name: string; meal: MealType; items: RecentFood[]; totals: { calories: number; protein_g: number; carbs_g: number; fat_g: number } }

export type CoachLanguage = 'en' | 'hi' | 'kn'
/** Water drunk on a day, in ml, against a goal based on body weight. */
export interface WaterDay { date: string; ml: number; goal_ml: number; glasses: number; goal_glasses: number }
export type BreakKind = 'travel' | 'festival'
/** A travel or festival break: maintenance calories and a paused streak until end_on. */
export interface Break { id: number; kind: BreakKind; label: string; start_on: string; end_on: string; note: string | null; active: boolean; days_left: number }
/** An exercise that can replace another mid-workout. */
export interface SwapOption { exercise_id: string; name: string; muscle: string; equipment: string[]; type: string; same_muscle: boolean }

/** A meal described by voice or text, split into foods to review. */
export interface MealTextResult { text: string; items: MealPhotoItem[]; totals: { calories: number; protein_g: number; carbs_g: number; fat_g: number }; source: string; notice: string | null; not_found: string[] }

/** Maintenance worked out from logged food and the weight trend. */
export interface AdaptiveEstimate {
  enabled: boolean; status: 'ready' | 'collecting'; formula_tdee: number; tdee: number; estimated_tdee: number | null
  logged_days: number; weigh_ins: number; weigh_span_days: number; window_days: number
  needs: { logged_days: number; weigh_ins: number; weigh_span_days: number }
  confidence: number; avg_intake?: number; weekly_change_kg?: number; difference?: number; capped?: boolean
}

export interface RecapPR { name: string; label: string; kg: number | null; reps: number; kind: string; date: string }
/** Monday-to-Sunday summary. */
export interface WeeklyRecap {
  which: 'last' | 'this'; start: string; end: string; days_in: number; name: string | null; empty: boolean; highlight: string
  workouts: { count: number; minutes: number; sets: number; volume_kg: number; days: string[]; planned: number; prev_count: number; prev_volume_kg: number }
  prs: RecapPR[]
  nutrition: { days_logged: number; calorie_target: number; protein_target: number; avg_calories: number | null; avg_protein: number | null; days_on_target: number; protein_days: number }
  weight: { weigh_ins: number; start_kg: number | null; end_kg: number | null; change_kg: number | null; goal: string }
  water: { days_logged: number; avg_ml: number | null; goal_ml: number; days_goal_met: number }
  streak: number; best_streak: number | null
}

/** Workout buddies: all a buddy can see is a first name, this week's workout days and a streak. */
export interface BuddyDay { date: string; trained: boolean; future: boolean }
export interface BuddyActivity { week: BuddyDay[]; workouts_this_week: number; planned_per_week: number | null; streak: number; on_break: boolean; trained_today: boolean; last_workout: string | null }
export interface Buddy { id: number; name: string; since: string; sharing: boolean; activity: BuddyActivity | null; nudged_today: boolean }
export interface BuddyNudge { id: number; from_id: number; from_name: string; at: string }
export interface LeaderRow { id: number; name: string; you: boolean; workouts: number; sets: number; rank: number }
export type ChallengeMetric = 'workouts' | 'sets' | 'minutes'
export interface ChallengeMember { id: number; name: string; you: boolean; value: number | null; hidden: boolean; rank?: number }
export interface BuddyChallenge {
  id: number; title: string; metric: ChallengeMetric; unit: string; start_on: string; end_on: string; status: 'upcoming' | 'active' | 'finished'
  days_left: number; starts_in: number; creator: string; is_creator: boolean; joined: boolean; members: ChallengeMember[]; leaders: string[]; winners: string[]
}
export interface BuddyOverview { code: string | null; sharing: boolean; max_buddies: number; buddies: Buddy[]; nudges: BuddyNudge[]; demo: boolean; leaderboard: LeaderRow[]; challenges: BuddyChallenge[] }

/** Patterns from your own logs. */
export interface Pattern { key: string; title: string; text: string; tone: 'watch' | 'info' | 'good'; tip: string | null; unit: string; focus: number; compare: { label: string; value: number }[] }
export interface PatternsResult { weeks: number; start: string; end: string; patterns: Pattern[]; logged_days: number; workouts: number; needs: string[]; note: string }

/** Fill my gap: foods that cover today's remaining protein (label is the serving as people say it). */
export interface GapItem { key: string; name: string; label: string; servings: number; grams: number; calories: number; protein_g: number; carbs_g: number; fat_g: number }
export interface GapOption { items: GapItem[]; protein_g: number; calories: number; within_calories: boolean }
export interface ProteinGapResult { date: string; status: 'on_track' | 'suggest' | 'partial' | 'none'; protein_gap: number; kcal_left: number; options: GapOption[]; note: string }

/** An intermittent fast (times are ISO instants in UTC). */
export interface Fast { id: number; started_at: string; ended_at: string | null; target_hours: number; goal_at: string; hours: number; goal_met: boolean; active: boolean }
export interface FastingOverview {
  active: Fast | null; history: Fast[]
  stats: { fasts_30d: number; goals_met_30d: number; longest_hours: number; average_hours: number }
  limits: { min_goal: number; max_goal: number }
}

/** Grocery list for a meal plan: raw shop amounts, grouped by aisle. */
export interface GroceryItem { name: string; amount: number | null; unit: string | null; text: string; meals: string[] }
export interface GroceryResult { plan_id: number; title: string; days: number; groups: { category: string; items: GroceryItem[] }[]; also: string[]; note: string }

/** Sets per muscle in the last 7 days and recovery (from /workouts/muscles). */
export type MuscleStatus = 'none' | 'low' | 'good' | 'high'
export interface MuscleInfo {
  muscle: string; sets: number; target_low: number; target_high: number; status: MuscleStatus
  last_trained: string | null; hours_since: number | null; recovery: 'fresh' | 'recovering' | 'ready'; ready_at: string | null
}
export interface MuscleMapData { start: string; end: string; experience: string; muscles: MuscleInfo[]; total_sets: number; summary: string }
export interface TrainingWeek { week_start: string; workouts: number; sets: number; volume_kg: number; muscles: Record<string, number> }

/** Your own exercises and routines. */
export type ExerciseKind = 'weighted' | 'bodyweight' | 'timed'
export interface CatalogueExercise { exercise_id: string; name: string; muscle: string; secondary: string[]; kind: ExerciseKind; equipment: string[]; custom: boolean; id?: number; notes?: string | null }
export interface RoutineItem { exercise_id: string; name: string; muscle: string; secondary: string[]; custom: boolean; timed: boolean; sets: number; reps: string; rest_seconds: number; missing?: boolean; superset_next?: boolean }
export interface Routine { id: number; name: string; exercises: RoutineItem[]; muscles: string[]; sets: number; minutes: number; last_used_at: string | null; created_at: string | null }

/** Health measures you track yourself. */
export type MeasureRange = '1m' | '3m' | '6m' | '1y' | 'all'
export interface MeasurePreset { key: string; name: string; unit: string; better: 'up' | 'down' | 'none'; min: number; max: number }
export interface HealthMeasure {
  id: number; name: string; unit: string; better: 'up' | 'down' | 'none'; count: number
  latest: { value: number; on: string } | null; change_30d: number | null; trend: 'up' | 'down' | 'flat'; good: boolean | null; spark: number[]
}
export interface HealthMeasureDetail extends HealthMeasure {
  range: MeasureRange; points: { id: number; date: string; value: number }[]; stats: { min: number; max: number; average: number } | null
}

/** A food that logs itself on chosen weekdays. */
export interface RepeatFood { id: number; meal: MealType; name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; weekdays: number[]; days_text: string; start_on: string; active: boolean }

/** Your own targets and lower-carb rest days. */
export interface MacroPlan { custom: { protein_g: number; carbs_g: number; fat_g: number } | null; rest_day_carbs_pct: number }
export interface CarbCycle { training_carbs_g?: number; rest_carbs_g?: number; average_carbs_g?: number; training_days?: string[]; rest_day_carbs_pct: number; needs_plan?: boolean }

/** The printable progress report. */
export interface ProgressReport {
  weeks: number; start: string; end: string
  person: { name: string; age: number; gender: string | null; height_cm: number; goal: string; target_weight_kg: number; diet: string; experience: string }
  weight: { points: { date: string; kg: number }[]; weekly: { week_start: string; avg_weight_kg: number; entries: number }[]; first: number | null; last: number | null; change: number | null; weigh_ins: number }
  food: { days_logged: number; days_total: number; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; protein_days: number; calorie_days: number; targets: { calories: number; protein_g: number; carbs_g: number; fat_g: number } }
  training: { workouts: number; per_week: number; minutes: number; sets: number; volume_kg: number; lifts: { name: string; kind: string; unit: string; first: number; last: number; best_label: string; prs: number; sessions: number }[] }
  body: { name: string; first: number; last: number; change: number }[]
  health: { name: string; unit: string; readings: number; first: number; last: number; average: number; low: number; high: number }[]
  water: { days: number; average_ml: number | null }
  fasting: { fasts: number; average_hours: number | null }
  note: string
}

/** A week of day plans. */
export interface PrepRow { key: string; name: string; grams: number; days: string[]; dishes: string[]; note: string | null }
export interface PrepBatch { cook_on: string; cook_day: string; covers: string[]; cook: PrepRow[]; fresh: PrepRow[] }
export interface WeekPlanDay { date: string; weekday: string; day_type: 'training' | 'rest' | null; plan: DietPlan }
export interface WeekPlan {
  id: number; title: string; style: 'variety' | 'prep'; start_on: string; preferences: Record<string, any>; days: WeekPlanDay[]
  average_calories: number; dishes: number; prep: PrepBatch[]; safety: string; created_at: string | null
}
