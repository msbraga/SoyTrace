type Tr = (pt: string, en: string) => string;

function texto(erro: unknown): { message: string; details: string } {
  if (typeof erro === "object" && erro !== null) {
    const o = erro as Record<string, unknown>;
    return {
      message: typeof o["message"] === "string" ? o["message"] : "",
      details: typeof o["details"] === "string" ? o["details"] : "",
    };
  }
  return { message: typeof erro === "string" ? erro : "", details: "" };
}

/** Converte erros do backend em mensagens que o usuário entende. */
export function mensagemErro(erro: unknown, tr: Tr): string {
  const { message, details } = texto(erro);
  const m = message;
  if (m.includes("SEM_AREA_OFICIAL"))
    return tr(
      "Envie e marque como oficial um documento de Área declarada antes de verificar.",
      "Upload a Declared area document and mark it as official before running the check.",
    );
  if (m.includes("SATELITE_INDISPONIVEL"))
    return tr(
      "As imagens de satélite não responderam agora. Nada foi registrado; tente de novo em alguns minutos.",
      "Satellite imagery did not respond. Nothing was recorded; try again in a few minutes.",
    );
  if (m.includes("TAMANHO_ARQUIVO_INVALIDO"))
    return tr(
      "Cada arquivo deve ter até 20 MB e não pode estar vazio.",
      "Each file must be at most 20 MB and cannot be empty.",
    );
  if (m.includes("FORMATO_INVALIDO"))
    return tr(
      "Formato não permitido para este tipo de documento.",
      "File format not allowed for this document type.",
    );
  if (m.includes("FORA_DO_BRASIL"))
    return tr(
      "O polígono está fora do contorno simplificado do Brasil. Confira as coordenadas e a projeção.",
      "The polygon is outside Brazil's simplified boundary. Check coordinates and projection.",
    );
  if (m.includes("PROJECAO_INVALIDA"))
    return tr("Use coordenadas WGS84 (EPSG:4326).", "Use WGS84 coordinates (EPSG:4326).");
  if (m.includes("GEOMETRIA_COMPLEXA"))
    return tr(
      "Simplifique o arquivo: máximo de 100 áreas e 10.000 vértices.",
      "Simplify the file: at most 100 areas and 10,000 vertices.",
    );
  if (m.includes("GEOMETRIA_INVALIDA") || m.includes("SEM_POLIGONO"))
    return tr(
      "O arquivo precisa conter um polígono fechado, válido e sem cruzamentos.",
      "The file must contain a closed, valid polygon without self-intersections.",
    );
  if (m.includes("ZIP_SEM_SHP"))
    return tr(
      "O ZIP deve conter exatamente um arquivo .shp e os arquivos auxiliares correspondentes.",
      "The ZIP must contain exactly one .shp file and its matching companion files.",
    );
  if (m.includes("ZIP_MUITO_GRANDE"))
    return tr(
      "O ZIP excede os limites de descompactação segura. Simplifique o shapefile.",
      "The ZIP exceeds safe decompression limits. Simplify the shapefile.",
    );
  if (m.includes("ARQUIVO_ILEGIVEL") || m.includes("ARQUIVO_INVALIDO"))
    return tr(
      "Não foi possível ler o arquivo. Confira se o conteúdo corresponde ao formato e tente de novo.",
      "Unable to read the file. Check that its contents match its format and try again.",
    );
  if (m.includes("ARQUIVO_INDISPONIVEL"))
    return tr(
      "O arquivo não está disponível. Tente abrir novamente.",
      "The file is unavailable. Try opening it again.",
    );
  if (m.includes("DOWNLOAD_NAO_AUTORIZADO"))
    return tr(
      "Seu papel permite apenas abrir o documento na tela.",
      "Your role only allows viewing the document on screen.",
    );
  if (m.includes("USUARIO_NAO_ENCONTRADO"))
    return tr(
      `Não encontramos uma conta aprovada com esse papel para "${details}". Confira o e-mail ou documento.`,
      `We couldn't find an approved account with that role for "${details}". Check the email or tax ID.`,
    );
  if (m.includes("VINCULO_DUPLICADO"))
    return tr(
      `"${details}" já está vinculado a este lote nesse papel.`,
      `"${details}" is already linked to this batch in that role.`,
    );
  if (m.includes("IMPORTADOR_JA_VINCULADO"))
    return tr(
      "Este lote já tem um importador vinculado. Encerre o vínculo atual antes de adicionar outro.",
      "This batch already has an importer. End the current link before adding another.",
    );
  if (m.includes("TALHAO_INVALIDO"))
    return tr("Escolha um talhão das suas fazendas.", "Choose a plot from your own farms.");
  if (m.includes("VOLUME_INVALIDO"))
    return tr("Informe um volume maior que zero.", "Enter a volume greater than zero.");
  if (m.includes("SAFRA_INVALIDA"))
    return tr("Informe a safra, por exemplo 2025/26.", "Enter the crop year, e.g. 2025/26.");
  if (m.includes("IDENTIFICADOR_INVALIDO"))
    return tr(
      "Informe o e-mail ou CNPJ de cada vínculo.",
      "Enter the email or tax ID for each link.",
    );
  if (m.includes("PAPEL_INVALIDO") || m.includes("VINCULOS_INVALIDOS"))
    return tr("Revise os vínculos informados.", "Review the links you entered.");
  if (
    m.includes("NAO_AUTORIZADO") ||
    m.includes("permission denied") ||
    m.includes("row-level security")
  )
    return tr("Você não tem permissão para fazer isso.", "You don't have permission to do this.");
  if (m.includes("PROPRIA_CONTA"))
    return tr(
      "Você não pode alterar a situação da sua própria conta.",
      "You can't change your own account status.",
    );
  if (m.includes("VINCULO_NAO_ENCONTRADO"))
    return tr("Esse vínculo já foi encerrado.", "That link has already ended.");
  if (m.includes("CONVITE_NAO_ENCONTRADO"))
    return tr("Esse convite não está mais disponível.", "That invitation is no longer available.");
  if (m.includes("Invalid login credentials"))
    return tr("E-mail ou senha incorretos.", "Incorrect email or password.");
  if (m.includes("Email not confirmed"))
    return tr(
      "Confirme seu e-mail pelo link que enviamos antes de entrar.",
      "Confirm your email using the link we sent before signing in.",
    );
  if (m.includes("Database error saving new user"))
    return tr(
      "Não foi possível criar a conta. Verifique se o documento já está cadastrado em outra conta.",
      "We couldn't create the account. Check whether this tax ID is already registered.",
    );
  if (m.includes("User already registered"))
    return tr("Já existe uma conta com esse e-mail.", "An account with this email already exists.");
  if (m.toLowerCase().includes("password"))
    return tr(
      "A senha não atende aos requisitos. Use pelo menos 8 caracteres.",
      "The password doesn't meet the requirements. Use at least 8 characters.",
    );
  if (m.includes("rate limit") || m.includes("security purposes"))
    return tr(
      "Muitas tentativas. Aguarde um minuto e tente de novo.",
      "Too many attempts. Wait a minute and try again.",
    );
  if (m.includes("violates foreign key"))
    return tr(
      "Este item está em uso e não pode ser removido.",
      "This item is in use and can't be removed.",
    );
  if (m.includes("Failed to fetch") || m.includes("NetworkError"))
    return tr(
      "Sem conexão. Verifique a internet e tente de novo.",
      "No connection. Check your internet and try again.",
    );
  return tr("Algo deu errado. Tente novamente.", "Something went wrong. Please try again.");
}
