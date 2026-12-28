import { NextRequest, NextResponse } from 'next/server';
import { filterPosts, getAllPosts, getPost } from '@/lib/posts';

// Node runtime (not edge): the tools read the article files through src/lib/posts.
const SERVER_INFO = {
  name: 'techblog',
  version: '1.0.0',
  description: 'Tech Blog MCP Server - Technical articles and programming content'
};

// These descriptions and schemas are what the DevHub catalog documents for this service.
const TOOLS = [
  {
    name: 'get_tech_posts',
    description: 'List published article metadata, newest first, with an optional exact tag filter.',
    inputSchema: {
      type: 'object',
      properties: {
        tag: { type: 'string', maxLength: 100 },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 }
      }
    }
  },
  {
    name: 'search_tech_content',
    description: 'Search published articles using the same words and fields as the Articles page.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', minLength: 1, maxLength: 100 }
      },
      required: ['query']
    }
  },
  {
    name: 'get_tech_post',
    description: 'Read one published article by slug. The body is returned as MDX source text.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', pattern: '^[a-z0-9-]{1,100}$' }
      },
      required: ['slug']
    }
  }
];

const summary = (post: { slug: string; title: string; date: string; excerpt: string; tags: string[] }) => ({
  slug: post.slug, title: post.title, date: post.date, excerpt: post.excerpt, tags: post.tags,
});

const textResult = (id: unknown, value: unknown) => NextResponse.json({
  jsonrpc: '2.0',
  id,
  result: { content: [{ type: 'text', text: JSON.stringify(value) }] }
});

const failure = (id: unknown, code: number, message: string) => NextResponse.json({
  jsonrpc: '2.0',
  id,
  error: { code, message }
});

export async function GET() {
  return NextResponse.json({
    ...SERVER_INFO,
    endpoints: { mcp: '/api/mcp' },
    availableMethods: ['initialize', 'tools/list', 'tools/call']
  });
}

async function handleMCPRequest(request: NextRequest) {
  try {
    const body = await request.json();
    const { method, params, id } = body;

    switch (method) {
      case 'initialize':
        return NextResponse.json({
          jsonrpc: '2.0',
          id: id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO
          }
        });

      case 'tools/list':
        return NextResponse.json({
          jsonrpc: '2.0',
          id: id,
          result: { tools: TOOLS }
        });

      case 'tools/call': {
        const args = params?.arguments ?? {};
        switch (params?.name) {
          case 'get_tech_posts': {
            const tag = typeof args.tag === 'string' ? args.tag.slice(0, 100) : '';
            const limit = Math.min(50, Math.max(1, Math.floor(Number(args.limit ?? 10)) || 10));
            return textResult(id, { posts: filterPosts(getAllPosts(), { tag }).slice(0, limit).map(summary) });
          }
          case 'search_tech_content': {
            const query = String(args.query ?? '').slice(0, 100);
            const results = query.trim() ? filterPosts(getAllPosts(), { q: query }) : [];
            return textResult(id, { query, results: results.map(summary) });
          }
          case 'get_tech_post': {
            const post = getPost(String(args.slug ?? ''));
            if (!post) return failure(id, -32602, `Article not found: ${String(args.slug ?? '')}`);
            return textResult(id, { post: { ...summary(post), content: post.content } });
          }
          default:
            return failure(id, -32601, `Tool ${String(params?.name)} not found`);
        }
      }

      default:
        return failure(id, -32601, 'Method not found');
    }
  } catch {
    return NextResponse.json({
      jsonrpc: '2.0',
      error: { code: -32700, message: 'Parse error' }
    }, { status: 400 });
  }
}

export { handleMCPRequest as POST };
