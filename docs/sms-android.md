# Receber SMS de um restaurante

O restaurante envia um SMS para o número da loja. O Android que tem esse cartão SIM encaminha a mensagem para a DDM. A equipa encontra o restaurante e o texto original em **Encomendas** e decide o que preparar. Os tablets e os telemóveis da equipa só precisam de abrir a app. A pré-visualização permite experimentar com dados fictícios.

## Ativação do serviço

1. Depois da aprovação da migração 007, registar o número de cada restaurante em formato internacional. Usar o nome que deve aparecer no cartão. O exemplo abaixo usa parâmetros a preencher por quem administra a base.

   ```sql
   INSERT INTO ddm_007.sms_senders (phone, restaurant_name)
   VALUES ($1, $2)
   ON CONFLICT (phone) DO UPDATE SET restaurant_name = EXCLUDED.restaurant_name;
   ```

2. No Worker **ddm-encomendas**, em **Settings → Variables and Secrets**, definir a variável de texto `DDM_SMS_HOST` com o domínio exato de produção, sem `https://`, caminho ou barra final. O Worker aceita a entrada de SMS apenas neste domínio. [Configuração da Cloudflare](https://developers.cloudflare.com/workers/configuration/environment-variables/)
3. Adicionar dois valores do tipo **Secret**. `DDM_SMS_TOKEN` é um segredo aleatório da loja, por exemplo 32 bytes gerados por um gestor de palavras-passe em hexadecimal. O Android usa esta credencial exclusivamente para entregar SMS. `SUPABASE_SERVICE_ROLE_KEY` é a chave de servidor do projeto que contém a 007 e fica exclusivamente no Worker. Guardar estes valores pelo painel da Cloudflare evita deixá-los no histórico de comandos. [Segredos dos Workers](https://developers.cloudflare.com/workers/configuration/secrets/) · [Chaves de API do Supabase](https://supabase.com/docs/guides/api/api-keys)
4. Publicar a versão aprovada. A PWA continua a servir os ficheiros estáticos. O endereço de receção é `https://<domínio-de-produção>/api/sms`. A falta de configuração devolve HTTP 503 a um envio. [Encaminhamento de ficheiros e pedidos no Worker](https://developers.cloudflare.com/workers/static-assets/binding/)

## No Android com o cartão da loja

Instalar **Automate**, da LlamaLab. Criar um fluxo por número autorizado e manter uma única cópia de cada fluxo a correr. Na ficha do fluxo, ativar o privilégio de receber SMS. Esta configuração destina-se a SMS de texto recebidos pela operadora. Algumas apps de mensagens podem consumir o SMS antes de o Automate o receber. [Automate para Android](https://llamalab.com/automate/) · [SMS received](https://llamalab.com/automate/doc/block/sms_received.html) · [Permissões](https://llamalab.com/automate/doc/security.html)

| Bloco | Configuração e ligação |
| --- | --- |
| **Flow beginning → Dialog input** | Escolher a entrada de palavra-passe oculta e guardar o valor em `token`. Introduzir `DDM_SMS_TOKEN` ao iniciar o fluxo. A saída **YES** continua. Assim a definição exportável do fluxo fica sem a credencial. |
| **Variable set → SMS received** | Guardar em `autorizado` o número internacional do restaurante. Em **Phone number** de entrada usar a expressão `autorizado`. Nas saídas, guardar **Phone number** em `origem` e **Message** em `mensagem`. |
| **Expression true?** | Usar `phoneFormat(origem, "e164", "PT") = autorizado`. Ligar **NO** de volta a **SMS received**. Neste ramo o fluxo só volta a escutar. |
| **Fork** | Ligar **YES** ao **Fork**. Ligar **OK** imediatamente a **SMS received**. A saída **NEW** entrega esta mensagem com a sua própria cópia dos valores. Assim continua a haver escuta durante uma falha de internet. |
| **Variable set** na saída **NEW** | Guardar em `corpo` a expressão abaixo **uma única vez**, antes do pedido HTTP. A hora representa a receção pelo fluxo. A variável conserva o mesmo identificador e texto em todas as tentativas. |

```text
jsonEncode({
  "id": uuid4(),
  "from": autorizado,
  "text": mensagem,
  "received_at": dateFormat(Now, "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "UTC", "en")
})
```

Usar o modo de expressão **fx** nos campos com expressões. O bloco **Fork** entrega as variáveis a cada ramo. Para retomar os ramos após reiniciar o telemóvel, ativar **Run on system startup** nas definições do Automate. [Fork](https://llamalab.com/automate/doc/block/fork.html) · [Persistência dos fluxos](https://llamalab.com/automate/doc/flow.html) · [phoneFormat](https://llamalab.com/automate/doc/function/phone_format.html) · [uuid4](https://llamalab.com/automate/doc/function/uuid4.html) · [dateFormat](https://llamalab.com/automate/doc/function/date_format.html)

### Envio e repetição

1. A seguir a **Variable set**, inserir **Failure catch**. Ligar **OK** a **HTTP request**. Usar `POST`, o endereço HTTPS configurado, **Request content type** `application/json`, **Request content body** `corpo` e **Request headers** com a expressão `{"Authorization": "Bearer " ++ token}`. Desativar o seguimento de redirecionamentos, usar a verificação normal do certificado, definir o tempo limite para 20 segundos e guardar **Response status code** em `estado`. [HTTP request](https://llamalab.com/automate/doc/block/http_request.html)
2. Com **Expression true?**, se `estado = 204` terminar este ramo num conector livre. O servidor dá a mesma resposta para receção, repetição e remetente ignorado. A confirmação do restaurante autorizado faz-se vendo o cartão na app.
3. Ligar uma falha de ligação na saída **FAIL** a **Delay** de 60 segundos, depois de volta à entrada de **Failure catch**. Usar o mesmo caminho após respostas 429 ou 5xx. A repetição volta diretamente a **Failure catch**, preservando `corpo`. Duas mensagens legítimas com texto idêntico recebem identificadores distintos. [Failure catch](https://llamalab.com/automate/doc/block/failure_catch.html)
4. Para 401, mostrar **Dialog input** oculto com “Verifica a chave SMS da loja”, guardar em `token` e voltar a **Failure catch**. Nos restantes erros, mostrar um aviso local “SMS por entregar. Verifica a configuração e consulta a mensagem na app SMS da loja.” Evitar incluir o texto, o número e a credencial nos avisos ou registos. [Dialog input](https://llamalab.com/automate/doc/block/dialog_input.html)

## Ensaio antes de usar na loja

Em **Histórico → SMS recebidos**, toca no restaurante para ler a mensagem original e ver a decisão da equipa. Nos SMS aceites, **Ver encomenda** abre o pedido correspondente, mesmo que a preparação seja para outro dia. **Atualizar** procura mensagens mais recentes. A indicação de configuração verifica se o serviço tem o domínio e as credenciais definidos. A chegada de um SMS do Android confirma o percurso até à fila.

Na pré-visualização, `/experimentar?rececao=teste#historico/sms` abre quatro SMS fictícios guardados no navegador.

No cartão, «Para amanhã às 18h, queria 4 robalos» sugere as 18h do dia seguinte à receção em Portugal continental. Tocar em **Aceitar** confirma o horário visível. Para o corrigir, tocar primeiro no horário. Se o texto deixar dúvidas, aparece **Hora a combinar**. O posto recebe a mensagem original.

Em **Posto sugerido**, «4 robalos e uma barca média» indica **Dois postos**. «Uma barca média com gamba e mexilhão» indica **Barcas**, onde se prepara também o marisco dessa barca. A equipa pode mudar o destino no cartão antes de aceitar. Para mensagens como «Queria o habitual», **Preparar em** começa no posto aberto.

Depois de aceitar um SMS para **Dois postos**, cada cartão destaca o excerto que lhe diz respeito quando o pedido é claro. Por exemplo, Peixe-Marisco lê «4 robalos de 1 kg cada, amanhados» e Barcas lê «uma barca média com gamba e mexilhão». **Ver SMS original** abre a mensagem completa no cartão. Quando a divisão é incerta, os dois postos mostram o original logo à partida.

O teste automático cobre o Worker com um destino simulado. A configuração do Automate e a receção pela operadora precisam de um ensaio no Android da loja.

1. Fazer chegar um SMS fictício de um número autorizado e verificar o restaurante e o texto nos dois postos.
2. Usar outro número para um segundo SMS. Confirmar que fica na app de mensagens do Android e que o fluxo permanece à espera, sem novo cartão.
3. Manter a rede móvel de voz/SMS e desligar apenas o Wi-Fi e os dados móveis. Fazer chegar dois SMS autorizados seguidos. Ao repor a internet, devem aparecer os dois cartões.
4. Repetir um envio com o mesmo `corpo` e verificar que o cartão aparece uma única vez. Repetir o ensaio de perda de internet com um reinício do Android para confirmar que o modelo concreto retoma os envios.
