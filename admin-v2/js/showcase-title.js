export function tituloVitrineValido(value) {
    const v = String(value ?? "");
    return Array.from(v).length <= 120 && v === v.trim() && !/[\r\n—–]/u.test(v) && /^[^:]{2,60}: [^\s].{9,}$/u.test(v);
}

export const TITULO_VITRINE_ERRO="Informe o título de vitrine no formato Nome do caso: gancho factual (até 120 caracteres).";
