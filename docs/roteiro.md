# Roteiro da DDM-Encomendas

O objetivo da loja é um pedido chegar a quem o prepara sem a equipa ter de o copiar de uma mensagem. Ao balcão, a equipa também precisa de registar encomendas no telemóvel, no tablet e nas TVs táteis dos postos. A TV dedicada aos clientes terá outro conteúdo.

## Próximo ensaio na loja

Em **Encomendas**, escolher **Todos os dias** para ver tudo o que ainda está nos postos. O aparelho guarda a escolha. Ao lado dos filtros de preparação, **Hoje**, **Amanhã** e o calendário permitem consultar um dia específico.

Para experimentar, abre **Amanhã** em Peixe-Marisco e toca no **+**. Uma folha nova já traz a data de amanhã. Se houver um rascunho, mantém o dia que escolheste para ele. Volta à fila, escolhe **Por preparar** e muda para **Barcas**. Vês as barcas de amanhã que ainda faltam preparar.

## Estado das nove entregas após a PR #27

| Entrega | Estado | O que a equipa pode fazer ou o que falta |
| --- | --- | --- |
| 1. Entrada comum para pedidos externos | Parcial | O percurso de SMS já permite **Aceitar**, **Contactar** e **Recusar**. No ensaio de um pedido misto, um toque distribui o trabalho pelos dois postos e a entrega fica disponível quando ambos terminam. Falta ligar os outros canais. |
| 2. Vários pedidos sem internet | Na app | Guardar três pedidos no mesmo aparelho, reabrir a app e ver o contador **por enviar**. Cada pedido chega uma vez à fila quando a ligação regressa. |
| 3. Retirar um duplicado | Na app | Tocar no caixote e confirmar retira o pedido das filas e do Histórico. Também funciona para pedidos por enviar. Para manter o registo e indicar um motivo, a equipa pode escolher **Cancelar encomenda**. |
| 4. Receber SMS reais no número da loja | Ativação adiada pela loja | **Histórico → SMS recebidos** já mostra o original, a decisão e a encomenda associada. Para o primeiro SMS pela operadora falta configurar o serviço e o Android, autorizar o número de um restaurante e testar o envio. |
| 5. Receber pedidos do WhatsApp da loja | Por integrar | Confirmar como a equipa usa a conta da loja e escolher a ligação. O ensaio será receber uma mensagem identificada como **WhatsApp** e decidi-la no posto. |
| 6. Receber pedidos do futuro site | Em ensaio na pré-visualização | Um pedido fictício identificado como **Site** já traz artigos, quantidades, corte e hora. Ao aceitar uma vez, os robalos e a gamba chegam a Peixe-Marisco e a barca chega a Barcas. O levantamento fica disponível depois dos dois postos terminarem. A ligação ao `ddm-website` fica para o projeto do site. |
| 7. Preparação por artigo | Na app | Juntar **Filetes** ou **Para forno** aos quatro robalos. Os dois quilos de gamba ficam na sua própria linha, com a respetiva preparação. |
| 8. Repetir pedidos habituais | Na app | No catálogo, repetir um artigo ou uma encomenda completa elegível a partir do **Histórico**. No **+ de Peixe-Marisco**, escolher o contacto, tocar em **Usar última folha** e rever o manuscrito antes de guardar para outro horário. |
| 9. Consultar os produtos mais pedidos | Na app | Em **Histórico → Mais pedidos**, escolher a loja ou um restaurante e o período. O relatório distingue quantidades em kg, unidades e dúzias, e indica quantas folhas manuscritas e SMS livres ficaram sem artigos identificados. |

As migrações 005 e 006 suportam a folha manuscrita e o caixote. A 007 foi aplicada em 30 de novembro de 2026. O ensaio na base partilhada confirmou que repetir um envio com a mesma referência cria um único pedido. A equipa também conseguiu aceitar, anular e recusar o pedido. O teste com o Android da loja fica para quando a equipa retomar os SMS reais. [Configuração do Android e ensaio de receção](sms-android.md)

## A validar com a equipa

Na TV de Peixe-Marisco, confirmar se o nome do restaurante, a hora, as quantidades e os cortes se leem à distância. Em Barcas, confirmar o destaque do preço, do nome da barca e do horário. A equipa das Barcas prepara também o seu próprio marisco. A lista da loja para as preferências de marisco do questionário continua em aberto.

Para o ensaio ao balcão, usar um pedido habitual de um restaurante, como «4 robalos de 1 kg cada, em filetes, e 2 kg de gamba da costa». Registá-lo no telemóvel e lê-lo na TV do posto. Verificar que a indicação de filetes fica junto dos robalos. Sem rede, o aparelho deve mostrar **Sem ligação** e o número de pedidos **por enviar**. Quando voltar a aparecer **Ligado**, a equipa deve encontrar cada pedido uma só vez na fila.
