/** Documentação OpenAPI das rotas da API (servida em /api/v1/docs). */

type Route = [method: string, path: string, summary: string, tag: string, auth?: "user" | "admin" | "none"];

const routes: Route[] = [
  ["post", "/auth/register", "Cadastro com e-mail e senha", "Autenticação", "none"],
  ["post", "/auth/verify-email", "Confirma o e-mail pelo token", "Autenticação", "none"],
  ["post", "/auth/resend-verification", "Reenvia o e-mail de confirmação", "Autenticação", "none"],
  ["post", "/auth/login", "Login com e-mail e senha", "Autenticação", "none"],
  ["post", "/auth/google", "Login ou cadastro com o token do Google", "Autenticação", "none"],
  ["post", "/auth/refresh", "Renova o access token (cookie httpOnly)", "Autenticação", "none"],
  ["post", "/auth/logout", "Revoga o refresh token", "Autenticação", "none"],
  ["post", "/auth/forgot-password", "Envia link de redefinição", "Autenticação", "none"],
  ["post", "/auth/reset-password", "Define nova senha", "Autenticação", "none"],
  ["get", "/me", "Lê o perfil", "Perfil"],
  ["patch", "/me", "Atualiza o perfil", "Perfil"],
  ["delete", "/me", "Exclui a conta (LGPD)", "Perfil"],
  ["get", "/me/export", "Exporta os dados do usuário (LGPD)", "Perfil"],
  ["post", "/me/seen", "Registra o acesso à tela do Compasso (Último acesso do admin)", "Perfil"],
  ["get", "/me/settings", "Preferências de alertas e duração da pausa de atenção", "Perfil"],
  ["put", "/me/settings", "Atualiza as preferências", "Perfil"],
  ["get", "/categories", "Lista categorias (padrão + do usuário)", "Agenda"],
  ["post", "/categories", "Cria categoria", "Agenda"],
  ["get", "/blocks", "Lista blocos (todos, ou o dia montado com ?date=)", "Agenda"],
  ["get", "/blocks/summary", "Blocos planejados por dia e como foram marcados (?from=&to=)", "Analytics"],
  ["post", "/blocks", "Cria bloco de um dia só ou recorrente", "Agenda"],
  ["patch", "/blocks/{id}", "Edita um bloco; em recorrentes, ?scope=single|following&date= edita só o dia ou ele e os seguintes (divide a série)", "Agenda"],
  ["delete", "/blocks/{id}", "Exclui um bloco; em recorrentes, ?scope=single|following&date= exclui só o dia ou ele e os seguintes", "Agenda"],
  ["post", "/blocks/copy-day", "Copia os blocos de um dia para outro", "Agenda"],
  ["put", "/blocks/{id}/logs/{date}", "Marca bloco como concluído, parcial ou não feito; vale para hoje e dias passados em que o bloco estava planejado", "Agenda"],
  ["get", "/compass/today", "Blocos de hoje ordenados, com o log do dia", "Compasso"],
  ["post", "/qp-sessions", "Inicia uma pausa de atenção", "Pausas de atenção"],
  ["patch", "/qp-sessions/{id}", "Encerra a pausa com o tempo realizado", "Pausas de atenção"],
  ["get", "/qp-sessions/summary", "Pausas de atenção por dia (?from=&to=)", "Analytics"],
  ["put", "/focus/{date}", "Grava a pergunta do foco do dia", "Foco do dia"],
  ["get", "/focus/summary", "Foco de cada dia e como foi marcado (?from=&to=)", "Analytics"],
  ["get", "/micro-habits", "Lista os micro-hábitos com os blocos em que estão encadeados", "Hábitos"],
  ["post", "/micro-habits", "Cria um micro-hábito", "Hábitos"],
  ["patch", "/micro-habits/{id}", "Edita um micro-hábito", "Hábitos"],
  ["delete", "/micro-habits/{id}", "Exclui um micro-hábito (os blocos ficam sem ele)", "Hábitos"],
  ["post", "/energy-checks", "Registra a nota de energia (0 a 10)", "Energia"],
  ["get", "/energy-checks/last", "Instante e nota do último registro de energia", "Energia"],
  ["get", "/energy-checks/summary", "Média de energia por hora do dia (?from=&to=)", "Analytics"],
  ["post", "/admin/auth/login", "Login de administradores", "Admin", "none"],
  ["post", "/admin/auth/refresh", "Renova o access token do painel", "Admin", "none"],
  ["post", "/admin/auth/logout", "Sai do painel", "Admin", "none"],
  ["get", "/admin/users", "Lista com busca, filtros e paginação", "Admin", "admin"],
  ["get", "/admin/users/{id}", "Detalhes do usuário", "Admin", "admin"],
  ["patch", "/admin/users/{id}/status", "Bloqueia ou desbloqueia", "Admin", "admin"],
  ["delete", "/admin/users/{id}", "Exclui o usuário", "Admin", "admin"],
  ["post", "/admin/users/{id}/resend", "Reenvia confirmação ou redefinição de senha", "Admin", "admin"],
  ["get", "/admin/dashboard", "Indicadores do dashboard", "Admin", "admin"],
  ["get", "/admin/reports/{type}", "Relatórios (cadastros | engajamento) com ?format=csv|pdf", "Admin", "admin"],
  ["get", "/admin/audit-logs", "Log de ações administrativas", "Admin", "admin"],
];

const paths: Record<string, Record<string, unknown>> = {};
for (const [method, path, summary, tag, auth = "user"] of routes) {
  paths[path] ??= {};
  paths[path][method] = {
    summary,
    tags: [tag],
    ...(auth === "none" ? { security: [] } : {}),
    parameters: [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
      name,
      in: "path",
      required: true,
      schema: { type: "string" },
    })),
    responses: { 200: { description: "OK" }, 400: { description: "Entrada inválida" }, 401: { description: "Não autenticado" } },
  };
}

export const openapi = {
  openapi: "3.0.3",
  info: { title: "Compasso: Agenda em Ritmo — API", version: "1.0.0" },
  servers: [{ url: "/api/v1" }],
  components: { securitySchemes: { bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } },
  security: [{ bearer: [] }],
  paths,
};
