import type { FastifyReply } from 'fastify';

const ok = (message: string, data: unknown = null, status = 200) => ({ status: true, message, data, httpStatus: status });
const fail = (message: string, status = 400, errors: unknown = {}) => ({ status: false, message, errors, httpStatus: status });

function send(reply: FastifyReply, value: ReturnType<typeof ok> | ReturnType<typeof fail>) {
  const { httpStatus, ...payload } = value;
  return reply.code(httpStatus).send(payload);
}

export { ok, fail, send };
