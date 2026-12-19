export class TemplateError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'TemplateError'; this.status = status; }
}
