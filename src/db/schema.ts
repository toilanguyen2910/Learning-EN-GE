import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Learner'),
  dailyGoal: integer('daily_goal').notNull().default(15),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dailyStudyLogs = pgTable(
  'daily_study_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    studyDate: text('study_date').notNull(), // YYYY-MM-DD
    flashcardsReviewed: integer('flashcards_reviewed').notNull().default(0),
    pronunciationChecks: integer('pronunciation_checks').notNull().default(0),
    dialoguesStudied: integer('dialogues_studied').notNull().default(0),
    tutorTurns: integer('tutor_turns').notNull().default(0),
    totalActions: integer('total_actions').notNull().default(0),
    studyMinutes: integer('study_minutes').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    userDateUnique: uniqueIndex('daily_study_logs_user_date_idx').on(
      table.userId,
      table.studyDate,
    ),
  }),
);

export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: text('lesson_id').notNull(),
    bestScore: integer('best_score').notNull().default(100),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => ({
    userLessonUnique: uniqueIndex('lesson_progress_user_lesson_idx').on(
      table.userId,
      table.lessonId,
    ),
  }),
);

export const usersRelations = relations(users, ({ many }) => ({
  dailyStudyLogs: many(dailyStudyLogs),
  lessonProgress: many(lessonProgress),
}));

export const dailyStudyLogsRelations = relations(dailyStudyLogs, ({ one }) => ({
  user: one(users, {
    fields: [dailyStudyLogs.userId],
    references: [users.id],
  }),
}));

export const lessonProgressRelations = relations(lessonProgress, ({ one }) => ({
  user: one(users, {
    fields: [lessonProgress.userId],
    references: [users.id],
  }),
}));
