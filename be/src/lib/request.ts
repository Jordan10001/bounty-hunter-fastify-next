import type { FastifyRequest } from 'fastify';

type SessionUser = { id: number; role: string };
type AuthRequest = FastifyRequest & { user: SessionUser };

function idParam(request: FastifyRequest) {
  const id = Number((request.params as { id?: string }).id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function pageInfo(page: number, perPage: number, total: number, rows: unknown[], request: FastifyRequest) {
  const last = Math.max(1, Math.ceil(total / perPage));
  const url = `${request.protocol}://${request.hostname}${request.url.split('?')[0]}`;
  const link = (p: number, label: string, active = false) => ({ url: p < 1 || p > last ? null : `${url}?page=${p}`, label, active });
  return { current_page: page, data: rows, first_page_url: `${url}?page=1`, from: total ? (page - 1) * perPage + 1 : null,
    last_page: last, last_page_url: `${url}?page=${last}`, links: [link(page - 1, '&laquo; Previous'), ...Array.from({ length: last }, (_, i) => link(i + 1, String(i + 1), page === i + 1)), link(page + 1, 'Next &raquo;')],
    next_page_url: page < last ? `${url}?page=${page + 1}` : null, path: url, per_page: perPage,
    prev_page_url: page > 1 ? `${url}?page=${page - 1}` : null, to: total ? Math.min(page * perPage, total) : null, total };
}

export type { AuthRequest, SessionUser };
export { idParam, pageInfo };
