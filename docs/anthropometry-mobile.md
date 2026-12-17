# Avaliação antropométrica no aplicativo

Entrada: Menu → Avaliações → Avaliação Antropométrica. O bloco aparece apenas
quando GET /api/v2/anthropometry/me/latest retorna uma avaliação publicada.
As consultas são vinculadas ao aluno autenticado e atualizadas ao retornar à tela.

## Telas e contrato

- Resumo: composição, IMC/RCQ/RCE, 15 perimetrias, 9 dobras, protocolo,
  interpretação/conclusão e PDF autorizado. Apenas Quadril, conforme a API.
- Histórico: paginação e abertura da avaliação selecionada no resumo.
- Evolução: quatro categorias, seleção de cada indicador, Todas/Últimas 2,
  gráfico SVG, variação e histórico. A consulta em lote percorre todas as páginas.
- Cada dobra e perimetria no resumo abre sua evolução. A lista de todas as dobras
  também permite trocar a seleção, exibindo a última medida válida e sua data.
- Medidas ausentes ficam como Não medida no histórico, interrompem as linhas e
  não entram como zero. Métodos incompatíveis não são conectados. A variação é
  fornecida pela API para o período inteiro; gordura corporal usa p.p.
- Baixar PDF usa o serviço autenticado e o seletor nativo de pasta no iOS/Android.
  Salva o arquivo com nome/data/versão, sem abrir o compartilhamento; arquivos
  existentes são preservados com sufixo numérico. Cancelar a seleção não exibe erro.

É necessário disponibilizar a API com o contrato OpenAPI 2.1.0, incluindo
POST /me/evolution/batch, filtro last e weightKg no histórico. Não há migrations
novas para este módulo mobile. Nenhum dado fictício é enviado à API.

## Validação

```sh
node --test scripts/test-anthropometry.cjs
npx tsc --noEmit
npx eslint app/anthropometry components/anthropometry hooks/useAnthropometry.ts services/anthropometry.service.ts types/anthropometry.ts utils/anthropometry.ts
npx expo export --platform ios --output-dir /tmp/foltz-ios
```

Os testes isolam as fronteiras nativas/API e verificam regras de visualização,
seleção de abas/avaliação/indicador, paginação e acesso ao PDF. Não substituem
validação em dispositivo: conferir VoiceOver/TalkBack, fonte ampliada, rotação,
voltar ao menu e baixar um PDF real na pasta escolhida com aluno de teste.
