import { next, rewrite } from '@vercel/functions';
import blogPaths from './.astro/blog-routes.json';
import { negotiateRequest } from './src/lib/contentNegotiation';

const publishedPosts = new Set(blogPaths);

export default function middleware(request: Request): Response {
    return negotiateRequest(request, { next, rewrite }, publishedPosts);
}

export const config = {
    // Skips any path whose last segment has a dot, so static files never invoke the middleware,
    // and the /ingest analytics proxy, whose JSON requests would otherwise get a 406.
    matcher: '/((?!ingest/|.*\\.[^/]*$).*)',
};
