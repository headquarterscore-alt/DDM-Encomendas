# Roteiro da DDM-Encomendas

O objetivo da loja é um pedido chegar a quem o prepara sem a equipa o ter de copiar de uma mensagem. WhatsApp, SMS e o futuro site são prioritários. Ao balcão, o **+** continua disponível no telemóvel pessoal da equipa, no tablet da loja e nas TVs táteis dos postos. A TV dedicada aos clientes terá outro conteúdo.

## Como deve funcionar na loja

- **Ao balcão.** «4 robalos de 1 kg cada e 2 kg de gamba da costa» entra tal como foi pedido. Se o cliente pedir filetes, a equipa toca num botão com ícone, cor e a palavra **Filetes** junto dos robalos. A gamba conserva a sua própria quantidade e preparação. A folha à mão continua disponível.
- **Nos postos.** A equipa pode criar e preparar encomendas em ambas as TVs. Em Peixe-Marisco, o restaurante ou cliente é o título e a hora o subtítulo. Em Barcas, destacam-se preço, nome da barca e hora de levantamento.
- **Pedidos de fora.** O pedido aparece automaticamente em **Encomendas**, no posto correspondente, com a origem, o remetente e o conteúdo original. A equipa pode **Aceitar**, **Contactar** ou **Recusar**. Quando a mensagem deixa dúvidas sobre o posto ou o produto, a equipa esclarece no próprio cartão.
- **Sem internet.** Cada aparelho pode guardar vários pedidos. O símbolo de ligação tem cor e texto. Verde, **Ligado**, quando a app consegue comunicar com a loja. Vermelho, **Sem ligação**, quando não consegue. Um contador como **3 por enviar** indica o que só está guardado naquele aparelho.

## Entregas propostas

A ordem abaixo é uma proposta. Cada número corresponde a uma mudança que a loja pode experimentar e aprovar por si.

| Ordem | Mudança | Como sabemos que funciona |
| --- | --- | --- |
| 1 | **Uma entrada comum para pedidos externos.** Criar uma ligação (API) que receba a origem, a referência e o conteúdo de cada pedido. Reutilizar o cartão já experimentado com **Simular SMS**. | Simular um pedido misto, aceitá-lo uma vez e ver peixe e barca nos respetivos postos. Repetir o mesmo envio e confirmar que continua a haver uma só encomenda. |
| 2 | **Vários pedidos sem internet.** Separar o rascunho que se está a escrever dos pedidos já confirmados no aparelho. Guardar cada pedido antes de o enviar e reutilizar o mesmo identificador nas novas tentativas. | Num telemóvel já usado pela equipa, desligar a rede, guardar três pedidos e fechar a app. Ao reabrir, os três continuam lá. Ao voltar a ligação, aparecem uma vez cada no posto certo e o contador volta a zero. |
| 3 | **Retirar um duplicado em dois toques.** Tocar no caixote e depois em **Confirmar remoção** com o nome e a hora à vista. A proposta é retirá-lo da fila e marcá-lo como cancelado no histórico. | Com dois pedidos iguais do mesmo restaurante, retirar só o que a equipa escolheu. Se o pedido retirado estava por enviar, voltar a ligar o aparelho e verificar que ele fica fora da fila. |
| 4 | **Receber SMS reais no número da loja.** Começar com um dos restaurantes que já encomenda por mensagem. Proponho este como primeiro canal real porque já temos número, remetentes habituais e um cartão de teste. | O restaurante envia o SMS para o número da loja. A equipa lê o original no posto e aceita-o sem o copiar. Uma segunda mensagem igual, enviada de propósito, pode originar outro pedido. |
| 5 | **Receber pedidos do WhatsApp da loja.** Ligar as mensagens à mesma entrada. Antes desta entrega, confirmar como a equipa usa a conta no telefone e qual a integração adequada para esse número. | Chega uma mensagem real de teste, identificada como **WhatsApp**. A equipa reconhece o restaurante, vê o texto completo e decide no posto como proceder. |
| 6 | **Receber pedidos do futuro site.** O `ddm-website` envia os artigos, as quantidades, os cortes e a hora através da mesma entrada. O site usa apenas as permissões necessárias para enviar o pedido. | Submeter uma encomenda mista no site e aceitá-la na loja. Concluir a barca deixa o peixe pendente. O levantamento só fica disponível quando ambos terminarem. |
| 7 | **Preparação por artigo e leitura à distância.** Experimentar **Para forno** e **Filetes** como atalhos de um toque. Escolher as cores com a equipa e manter palavras legíveis. | Criar quatro robalos para filetes e dois quilos de gamba. Vistos na TV do posto e no telemóvel, «Filetes» e «4 robalos» estão juntos. A indicação aplica-se apenas à linha dos robalos. |
| 8 | **Repetir o que um restaurante costuma pedir.** A partir do histórico, tocar no artigo habitual, recuperar quantidade e preparação e ajustar para o novo dia. | Repetir quatro robalos para o mesmo restaurante, alterar para seis e guardar. O histórico passa a mostrar o pedido de quatro e o de seis nas datas certas. |
| 9 | **Ver os produtos mais pedidos.** Escolher um restaurante ou a loja inteira e um período. Começar pelos artigos identificados no catálogo ou recebidos do site. A folha livre continua a servir para escrever à mão. | Conseguir responder a «O que é que o Mar Azul mais pediu este mês?». O relatório distingue número de encomendas de quantidades em kg ou unidades e indica quantas folhas manuscritas ficaram sem artigos identificados. |

## Preparação técnica e melhorias em espera

No **+ de Peixe-Marisco**, escolhe um contacto habitual e toca em **Usar última folha**. A app procura a folha com levantamento mais recente até hoje entre os pedidos ativos ou entregues desse contacto. Podes acrescentar instruções à mão e escolher o novo dia ou hora. **Guardar** cria uma nova encomenda.

Em **Histórico**, abre uma encomenda de catálogo de Peixe-Marisco e toca em **Repetir encomenda** para recuperar os vários artigos de uma vez. Revê o dia e a hora e confirma. **Editar artigos** permite mudar, por exemplo, apenas os quilos de gamba. A cópia conserva o contacto, a modalidade de entrega e as notas. O atalho aparece quando o catálogo consegue reproduzir o pedido completo.

Em **Histórico → Mais pedidos**, a equipa escolhe toda a loja ou um restaurante com nome escrito. O período usa a data prevista de cada encomenda ativa ou entregue. Cada produto conta uma vez por encomenda e conserva as quantidades em kg, unidades ou dúzias. As folhas manuscritas e os SMS livres aparecem no fim da consulta com a respetiva contagem.

As migrações 005 e 006 suportam a folha manuscrita e o caixote na base da loja. A 007 foi aplicada em 30 de novembro de 2026. O ensaio na base partilhada confirmou que repetir uma mensagem cria um único pedido e que a equipa o pode aceitar nos dois postos, anular e recusar. O primeiro SMS pela operadora requer configurar o serviço de receção e o Android da loja, e autorizar o número de um restaurante. [Configuração do Android e ensaio de receção](sms-android.md)

O ensaio visual pode avançar em paralelo à preparação dos canais. O teste é abrir o **+** tanto no telemóvel como na TV do posto, escrever os robalos e a gamba e encontrar o pedido na fila. As preferências de marisco das Barcas ficam para quando a loja entregar a lista.

A primeira experiência proposta é acompanhar um pedido externo fictício desde a chegada até aos dois postos. A equipa pode ajustar esse percurso antes de escolher ou contratar qualquer integração.
