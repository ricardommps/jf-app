# Compartilhamento de corrida Garmin

O aplicativo recebe texto/URL do compartilhamento do Garmin Connect em Android e iOS, consulta as atividades próprias no backend e reutiliza a tela `workout/runner-finish/screens/outdoor.tsx` para conferir e finalizar a corrida.

## Comportamento

- Compartilhar uma atividade no Garmin Connect → selecionar Foltz → consultar a atividade na API.
- O texto recebido é validado e apenas a URL canônica é mantida em memória. Parâmetros `share_unique_id` são descartados; nenhum link é buscado por WebView ou scraping.
- Se o aluno não está autenticado, preservar a intenção em memória até o login. Troca de conta/logout limpa a intenção e o cache Garmin. Não persistir atividades no armazenamento do celular.
- Sem conexão/permissão Garmin, apresentar acesso à conexão existente e permitir continuar com a atividade depois de autorizar.
- Enquanto a Garmin não enviou a atividade, mostrar espera e consultar novamente até seis respostas pendentes (intervalo mínimo de dez segundos). O aluno pode repetir a consulta manualmente. A consulta pausa fora da tela ou com o app em segundo plano.
- Um único candidato no mesmo dia, sem outros candidatos, abre a finalização diretamente. Mais de um candidato, ou somente atrasados, exige seleção. Exibir a data prevista de cada treino. A data da corrida é a data local fornecida pela API, independentemente da data de compartilhamento.
- Candidatos têm paginação de 30 itens; os atrasados também podem pertencer a outro ano. O backend continua responsável por elegibilidade, propriedade e prevenção de duplicidades.
- Preencher link, data realizada, distância, duração, pace e PSE disponíveis. Ausentes ficam `null` e aparecem como “Não informado”. Zero explícito é distinto de ausência. A sensação Garmin (0–100) é exibida separadamente da PSE.
- O formulário consulta dados complementares FIT pendentes por até doze respostas, a cada dez segundos, e oferece atualização manual. Essa consulta também aciona o processamento sob demanda no backend, sem depender exclusivamente do agendador.
- Chegada tardia do FIT não sobrescreve escolhas explícitas do aluno, inclusive uma escolha igual ao valor inicial ou a opção de deixar PSE sem informação.
- Distância/duração/pace/PSE são editáveis. Comentários são informados pelo aluno. O pace usa minutos e segundos, com o seletor de tempo existente adaptado para duas colunas.
- Valores dos pickers atuais usam km × 100 e MMSS. Ao salvar, converter somente campos editados para metros e segundos/km. Omitir medidas não editadas preserva a precisão original Garmin no backend.
- Salvar usa exclusivamente `POST /garmin/activities/{id}/finalize`. Repetir após perda de conexão é seguro pelo vínculo idempotente do backend. Bloquear duplo toque localmente. Após salvar, abrir os detalhes do treino existente e invalidar as consultas de treinos/histórico.
- Atividade já vinculada abre o treino existente; atividade não corrida, ausência de treino, erro de rede e conflito têm mensagens próprias.

Há também acesso manual em **Menu → Integrações → Garmin → Finalizar corrida com link Garmin**. Pode ser usado colando o link, inclusive durante testes sem compartilhamento nativo.

## Configuração nativa e publicação

- `expo-share-intent` **5.1.1**, compatível com Expo SDK 54, substitui a biblioteca antiga de compartilhamento.
- Android: `ACTION_SEND`, `text/plain`, `singleTask`.
- iOS: Share Extension para texto e uma URL, com App Group gerado pelo plugin. No EAS, provisionar o target adicional e habilitar o App Group para o app e a extensão quando solicitado pelo fluxo de credenciais.
- `app/+native-intent.tsx` encaminha o transporte iOS `jfapp://dataUrl=...` para uma rota existente. O provider lê a URL original, sem encaminhá-la como parâmetro de navegação.
- Versão do app elevada a **1.3.8**. O runtime acompanha `appVersion`, evitando enviar código que exige o módulo nativo aos binários 1.3.7.
- **É necessário um novo build Android/iOS. Uma atualização OTA não instala a extensão ou o módulo nativo.** Não funciona como compartilhamento nativo no Expo Go. O recebimento real pelo sistema ainda precisa ser validado em dispositivo com o novo binário.
- As pastas nativas são geradas e ignoradas pelo Git. Para build local, regenerar pelo Expo prebuild; no EAS, usar os perfis existentes. Nesta entrega, a geração nativa foi verificada em cópia temporária sem alterar as pastas locais.
- Antes de testar contra produção, publicar o backend de atividades, aplicar sua migration e habilitar o webhook conforme `jf-app-api/docs/garmin/activities.md`. Não há segredo Garmin novo no mobile; usar o JWT do aluno e a API configurada em `ENV.API_URL`.
- Não houve submissão às lojas nem alteração do canal `production`. Foram gerados APKs internos e publicada a correção Android no canal `production-apk`.

## Privacidade

Não registrar payloads ou erros Axios com dados Garmin. O serviço usa exceções sanitizadas e o cliente HTTP exclui os endpoints Garmin do monitoramento. Edições de finalizações Garmin são marcadas como sensíveis. Replays mascaram textos e imagens. Métricas/URLs compartilhadas não são colocadas em parâmetros de navegação. Testes usam somente dados sintéticos.

## Verificação

```sh
node --test scripts/test-garmin.cjs scripts/test-garmin-activities.cjs scripts/test-anthropometry.cjs
npx tsc --noEmit
npx expo export --platform ios --output-dir /tmp/foltz-garmin-ios
npx expo export --platform android --output-dir /tmp/foltz-garmin-android
```

Checklist em novo binário instalado:

1. App fechado e aberto: compartilhar texto/link de uma corrida pelo Garmin Connect.
2. Sem login: entrar e continuar a mesma atividade. Logout/troca de conta não deve recuperar a atividade anterior.
3. Uma corrida do dia → abrir formulário; múltiplos candidatos → escolher; somente atrasados → escolher pela data.
4. JSON antes do FIT → aguardar PSE; editar/limpar a PSE antes da chegada do FIT e confirmar que permanece a escolha do aluno.
5. Ausência de PSE/medidas, PSE zero, PSE fracionária, sensação separada, datas próximas à meia-noite e treinos de outro ano.
6. Sem internet, atividade ainda não sincronizada, permissão negada, atividade não corrida e treino já finalizado.
7. Tocar Salvar duas vezes e repetir depois de uma falha de conexão: deve existir somente uma finalização.
8. Confirmar que finalização manual e importação Strava continuam disponíveis fora do fluxo Garmin.

## APK de instalação direta com API de produção

O perfil `production-apk` herda as variáveis do perfil de produção, gera `apk` com distribuição interna e usa o canal separado `production-apk`. Incrementa o versionCode do APK para permitir substituir a instalação anterior; não envia o aplicativo à Play Store.

```sh
eas build --platform android --profile production-apk
```

O APK inclui a implementação nativa do compartilhamento e pode ser instalado diretamente no Android. Se o sistema recusar a atualização por assinatura diferente da versão instalada pela Play Store, será necessário remover essa instalação antes de instalar o APK. As avaliações e os treinos permanecem no backend; é preciso entrar novamente na conta.

## Correção da abertura por compartilhamento (APK substituto)

O receiver agora registra os listeners nativos antes de solicitar o Intent inicial. Um plugin preserva o texto no `MainActivity.onCreate` e `onNewIntent`, convertendo `CharSequence` em String. O estado de compartilhamento é mantido durante a restauração da sessão, e o layout de autenticação escolhe a atividade Garmin em vez de forçar a Home. Atualizações OTA e notificações de abertura aguardam o fim desse fluxo.

Os perfis `production` e `production-apk` também forçam `APP_ENV=prod`, API de produção e `IS_DEV=false`, mesmo quando a máquina local possui `.env` de desenvolvimento. A verificação do APK precisa ler `assets/app.config` (ambiente Expo), e não somente `assets/app.manifest` (manifesto de assets).

### Artefato corrigido

APK final: **1.3.8 (61)**, build EAS `de0c092b-6049-4f53-a556-75d82bfe2894`. Substitui o APK 59; o build intermediário 60 foi cancelado. Assinatura, `ACTION_SEND`/`text/plain`, package e configuração embarcada foram verificados. O `assets/app.config` confirma `APP_ENV=prod`, `EXPO_PUBLIC_IS_DEV=false` e API `https://jf-app-api.vercel.app`.

Aberturas com texto formatado e com o app em segundo plano foram testadas em Android temporário sem conta real, sem internet e após limpar somente os dados dessa instância de teste. A restauração de sessão autenticada é coberta pelo teste do componente real de autenticação com contextos sintéticos. O teste final com Garmin Connect e a conta do aluno deve ser repetido no dispositivo.
