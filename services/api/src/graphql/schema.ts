import { createSchema, createYoga } from 'graphql-yoga';
import { GraphQLError } from 'graphql';
import type { Container } from '../container.js';
import { AppError, UnauthorizedError } from '../domain/errors.js';
import { bossFor } from '../domain/boss.js';
import type { Project } from '../domain/types.js';
import { bearerToken } from '../http/middleware.js';

type Context = {
  userId: string | null;
}

const typeDefs = /* GraphQL */ `
  enum TaskStatus { todo in_progress done }
  enum TaskPriority { low medium high }

  type User { id: ID! email: String! name: String! }

  type Task {
    id: ID!
    title: String!
    description: String
    status: TaskStatus!
    priority: TaskPriority!
    dueDate: String
    createdAt: String!
    updatedAt: String!
  }

  type StatusBreakdown { todo: Int! in_progress: Int! done: Int! }
  type PriorityBreakdown { low: Int! medium: Int! high: Int! }

  type Insights {
    total: Int!
    completed: Int!
    completionRate: Float!
    overdue: Int!
    healthScore: Int!
    byStatus: StatusBreakdown!
    byPriority: PriorityBreakdown!
  }

  type Project {
    id: ID!
    name: String!
    description: String
    createdAt: String!
    taskCount: Int!
    tasks(status: TaskStatus): [Task!]!
    "Null when the analytics service is unavailable."
    insights: Insights
    "The project's boss: its HP is the XP of all quests; finished quests deal damage."
    boss: Boss!
  }

  type Boss { name: String! icon: String! maxHp: Int! hp: Int! defeated: Boolean! }
  type DayXp { day: String! xp: Int! }
  type Loadout { theme: String! frame: String! }

  type Badge {
    id: ID!
    name: String!
    icon: String!
    description: String!
    "Null while the badge is still locked."
    earnedAt: String
  }

  type Player {
    level: Int!
    totalXp: Int!
    xpIntoLevel: Int!
    xpForNextLevel: Int!
    currentStreak: Int!
    longestStreak: Int!
    questsCompleted: Int!
    epicCompleted: Int!
    badges: [Badge!]!
    "XP per day for the last 7 days, oldest first."
    weeklyXp: [DayXp!]!
    "Coins to spend in the shop: XP earned minus coins spent."
    coins: Int!
    loadout: Loadout!
  }

  input ProjectInput { name: String! description: String }
  input TaskInput { title: String! description: String priority: TaskPriority dueDate: String }

  type Query {
    me: User!
    player: Player!
    projects: [Project!]!
    project(id: ID!): Project
  }

  type Mutation {
    createProject(input: ProjectInput!): Project!
    createTask(projectId: ID!, input: TaskInput!): Task!
    updateTaskStatus(id: ID!, status: TaskStatus!): Task!
  }
`;

function requireUser(ctx: Context): string {
  if (!ctx.userId) throw new UnauthorizedError();
  return ctx.userId;
}

const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : d);

export function createGraphQLHandler(c: Container) {
  const schema = createSchema<Context>({
    typeDefs,
    resolvers: {
      Query: {
        me: (_p, _a, ctx) => c.auth.me(requireUser(ctx)),
        player: (_p, _a, ctx) => c.player.getProfile(requireUser(ctx)),
        projects: (_p, _a, ctx) => c.projects.list(requireUser(ctx)),
        project: async (_p, { id }: { id: string }, ctx) => {
          try {
            return await c.projects.getOwned(requireUser(ctx), id);
          } catch (e) {
            if (e instanceof AppError && e.code === 'NOT_FOUND') return null;
            throw e;
          }
        },
      },
      Mutation: {
        createProject: (_p, { input }, ctx) => c.projects.create(requireUser(ctx), input),
        createTask: (_p, { projectId, input }, ctx) => c.tasks.create(requireUser(ctx), projectId, input),
        updateTaskStatus: (_p, { id, status }, ctx) => c.tasks.update(requireUser(ctx), id, { status }),
      },
      Project: {
        createdAt: (p: Project) => iso(p.createdAt),
        taskCount: (p: Project, _a, ctx) => c.tasks.count(requireUser(ctx), p.id),
        tasks: (p: Project, { status }, ctx) => c.tasks.list(requireUser(ctx), p.id, status ?? undefined),
        insights: (p: Project, _a, ctx) => c.insights.forProject(requireUser(ctx), p.id),
        boss: async (p: Project, _a, ctx) => bossFor(p.id, await c.tasks.list(requireUser(ctx), p.id)),
      },
      Player: {
        coins: async (_p, _a, ctx) => (await c.shop.getShop(requireUser(ctx))).coins,
        loadout: (_p, _a, ctx) => c.shop.getLoadout(requireUser(ctx)),
      },
      Task: {
        createdAt: (t) => iso(t.createdAt),
        updatedAt: (t) => iso(t.updatedAt),
      },
    },
  });

  return createYoga<object, Context>({
    schema,
    graphqlEndpoint: '/graphql',
    context: ({ request }) => {
      const token = bearerToken(request.headers.get('authorization'));
      // An invalid token means "anonymous"; resolvers that need a user reject it.
      let userId: string | null = null;
      if (token) {
        try {
          userId = c.auth.verifyToken(token);
        } catch {
          userId = null;
        }
      }
      return { userId };
    },
    maskedErrors: {
      // Domain errors are safe to show; anything else is masked as "Unexpected error".
      maskError: (error, message) => {
        const original = (error as GraphQLError).originalError;
        if (original instanceof AppError) {
          return new GraphQLError(original.message, {
            extensions: { code: original.code, details: original.details },
          });
        }
        return new GraphQLError(message);
      },
    },
    logging: false,
  });
}
