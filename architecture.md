# Arquitectura e design — Xtatura

## Estrutura do site

O projecto é um único site estático, publicado em `https://xtatura.vercel.app` e sincronizado com o repositório `xtatura-coder/Xtatura`.

- `/`: homepage da marca pessoal Xtatura.
- `/associadossolexpress`: página Sol Express preservada, com identidade, conteúdo, assets e CTAs próprios.
- Não existe backend, base de dados, autenticação ou dependência de runtime.
- Cada rota é um ficheiro HTML independente e pode ser aberta directamente, actualizada e partilhada.

## Homepage Xtatura

A homepage usa o logótipo oficial enviado, fundo branco, tipografia de sistema, contraste em castanho escuro e espaços amplos. A mensagem é curta e directa: empreendedor digital, fundador de projectos e parceiro de crescimento no mercado angolano.

Princípios:
- minimalismo editorial;
- hierarquia tipográfica forte;
- poucos elementos e pouca carga visual;
- carregamento rápido, sem fontes externas;
- layout responsivo para telemóvel e computador;
- ligação directa para a área de associados.

## Área Sol Express

A rota `/associadossolexpress` conserva a landing page Sol Express existente: amarelo, preto e branco, logótipo oficial, mascote Heatty, benefícios, CTAs WhatsApp e comportamento mobile-first. A homepage Xtatura não reutiliza conteúdos ou elementos visuais Sol Express.

## Publicação

O projecto Vercel existente `xtatura` serve o repositório GitHub `xtatura-coder/Xtatura`. O build estático inclui a homepage, a rota dos associados, os manifests e os assets locais.
