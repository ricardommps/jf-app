# Garmin Connect no aplicativo Foltz

## Configuração para produção

No projeto **jf-app-api** da Vercel, configurar:

```dotenv
GARMIN_APP_RETURN_URI=jfapp:///garmin
```

Fazer um novo deploy da API após alterar a variável. A tentativa de conexão guarda a URI de retorno no momento em que é criada: tentativas antigas continuam com a configuração anterior. Iniciar uma nova tentativa pelo app depois do deploy.

O OAuth redirect URL cadastrado no portal Garmin e a variável `GARMIN_REDIRECT_URI` continuam apontando para o callback HTTPS do backend. Não substituir esse callback pela URI do aplicativo.

O app não contém Client Secret, chave de criptografia ou tokens Garmin, e não precisa de variáveis Garmin extras no Expo. Utiliza a API selecionada em `EXPO_PUBLIC_API_URL` e a autenticação já existente. App e callback precisam usar o mesmo ambiente de backend/banco.

## Navegação e experiência

- Menu → **INTEGRAÇÕES → Garmin Connect**, disponível para todos os alunos, inclusive de força.
- Rota `/garmin` (retorno `jfapp:///garmin`), com consulta de status, conexão, permissões, atualização e desconexão com confirmação.
- `POST /garmin/connect` retorna a URL; o app valida o destino e abre a sessão de autorização no navegador do sistema. A senha Garmin não é solicitada na Foltz.
- Após o retorno, sempre consulta `GET /garmin/status`. Os parâmetros `connected` e `reason` não são prova de conexão nem permitem alterar o banco.
- Retorno com app já aberto é tratado pela sessão do navegador. Se o app for aberto pelo link, a mesma rota consulta a API após restaurar a sessão Foltz. Sem login, solicita autenticação antes de fazer requisições.
- Cancelar a autorização mantém o vínculo anterior, se existir. Erros, autorização recusada, conta já vinculada e conexão expirada possuem mensagens próprias.
- As permissões `ACTIVITY_EXPORT` e `WORKOUT_IMPORT` são exibidas separadamente. Permissões ausentes não são apresentadas como concedidas.
- `POST /refresh` atualiza permissões e permite a renovação no backend. O app consulta novamente o status ao voltar à tela e ao retornar ao primeiro plano.
- Desconexão usa `DELETE /disconnect`. Em falha temporária, mantém o vínculo e permite tentar novamente. Se `remoteRevoked=false`, orienta a remover a Foltz também dos aplicativos conectados no Garmin Connect.
- Cache separado por aluno; uma autorização pendente não grava estado de outra sessão após troca de conta/logout. A consulta de status não usa cache como confirmação de um callback.

A apresentação usa os componentes Header e Button existentes e o ícone oficial Garmin Connect fornecido no pacote de branding. Atribuições de dados e modelo do dispositivo serão necessárias quando houver exibição de atividades; esta tela mostra somente o vínculo e suas permissões.

## Instalação e teste

O esquema `jfapp` já consta no app.config.js e nos projetos nativos Android e iOS existentes. Não foi adicionada dependência ou alteração nativa. Para testar o retorno, usar o aplicativo Foltz instalado ou um development build com esse esquema; Expo Go e a versão web não recebem essa URI e o botão orienta usar o app instalado.

Após disponibilizar este código ao aplicativo:

1. Configurar a URI de retorno na API e fazer deploy.
2. Entrar na Foltz como o aluno da conta a conectar.
3. Abrir Menu → Integrações → Garmin Connect e tocar **Conectar Garmin**.
4. Autorizar no navegador. Confirmar que retorna à Foltz e mostra **Conta conectada** a partir da API.
5. Testar cancelamento, permissões parciais, atualização, desconexão e retorno ao app que estava fechado.

Envio de treinos e importação de atividades ainda não estão disponíveis. A tela informa essa limitação e não apresenta permissões concedidas como prova de sincronização implementada.

## Privacidade e validação

O transporte compartilhado continua gerenciando o JWT Foltz. Erros de chamadas Garmin não são enviados como exceções Axios completas ao Sentry; as mensagens de tela são locais e não exibem payloads do provedor. URLs Garmin/OAuth e callbacks são filtrados dos breadcrumbs e das requisições de eventos. Nenhum dado real Garmin é necessário para executar os testes.

```sh
node --test scripts/test-garmin.cjs
npx tsc --noEmit
```

Os testes cobrem validação de URL, retorno forjado, confirmação na API, recusa, cancelamento, falhas, troca de sessão, contratos do serviço, revogação parcial e filtros de URLs sensíveis. O teste real em dispositivo depende do deploy da API com a URI de retorno configurada e da instalação/atualização do aplicativo.


O compartilhamento de corridas e a finalização com dados Garmin estão descritos em [Atividades Garmin](garmin-activities.md). Essa entrega exige novo build nativo 1.3.8.
