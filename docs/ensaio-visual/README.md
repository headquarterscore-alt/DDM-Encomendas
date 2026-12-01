# Encomendas no telemóvel e no PC

Abre a fila da Casa da Ria e do Mar Azul e alterna entre **Atual** e **Compacta** no topo. Podes mudar de posto, filtrar por amanhã ou marcar uma encomenda como pronta. As duas vistas mostram os mesmos pedidos fictícios e conservam as tuas ações. [Experimentar a fila](https://feat-ensaio-visual-ddm-encomendas.headquarters-core.workers.dev/experimentar?dias=teste&visual=teste#encomendas/bancada)

## O que muda ao trabalhar

- **Peixe-Marisco.** O primeiro elemento do cartão é o nome do cliente. A hora vem logo abaixo e cada produto conserva a sua quantidade, unidade e corte. Tocar no nome continua a abrir o detalhe, onde se pode consultar a referência. «Prioritária» e «Dois postos» continuam visíveis quando se aplicam.
- **Barcas.** O preço e o nome da barca abrem o cartão, seguidos do horário. O ganho de espaço vem sobretudo do topo da fila. A escrita do cliente mantém o espaço que já tinha.
- **PC.** Os dois postos passam a botões ao lado da data e da hora. O verde-petróleo identifica o posto escolhido. O **+** verde, o estado da ligação e o modo posto ficam à direita. Os filtros de estado e de data ocupam extremos da mesma linha.
- **Telemóvel.** O nome da fila, a contagem e os dois postos partilham uma linha. Os filtros mantêm a sua área de toque. No cartão, o espaço retirado entre elementos aproxima o produto e «Pronta». O botão mantém 60 px de altura.

## Comparação com a mesma encomenda

Distância, em píxeis, do topo do ecrã até ao início do primeiro cartão ou botão em Peixe-Marisco. Medições no Chrome com «Todos os dias», a encomenda de 2 kg de gamba da Casa da Ria e a faixa de ensaio nas duas versões.

| Ecrã | Primeiro cartão · Atual → Compacta | Botão «Pronta» · Atual → Compacta |
| --- | ---: | ---: |
| Telemóvel · 320 × 740 | 462 → 411 | 655 → 576 |
| Telemóvel · 390 × 844 | 462 → 411 | 655 → 576 |
| PC · 1280 × 800 | 521 → 365 | 770 → 538 |
| PC · 1756 × 900 | 527 → 365 | 776 → 538 |

A 320 × 740, a navegação inferior começa aos 679 px. Antes tapava parte de «Pronta». Na compacta, o botão termina aos 636 px. No posto Barcas, o primeiro «Pronta» sobe de 654 para 596 px no telemóvel de 390 px e de 720 para 558 px no PC de 1756 px.

| | Atual | Compacta |
| --- | --- | --- |
| Telemóvel | [Ver captura](telemovel-atual.webp) | [Ver captura](telemovel-compacta.webp) |
| PC | [Ver captura](pc-atual.webp) | [Ver captura](pc-compacta.webp) |

## Infraestrutura

**O ensaio pode ficar separado da loja.** A produção e a pré-visualização usam o mesmo HTML e os mesmos estilos da fila. A página de ensaio usa uma base local fictícia e bloqueia ligações externas. A escolha Atual/Compacta vive no endereço de ensaio. A app instalada já guarda os recursos para reabrir sem rede e os pedidos por enviar ficam em IndexedDB, associados ao utilizador e ao identificador do envio. A comparação também foi reaberta offline. [Build](../../build.mjs) · [Cache da app](../../service-worker.template.js) · [Fila de envio](../../src/outbox.js)

**O primeiro alvo de desempenho é a instalação no telemóvel.** O conjunto de produção preparado para uso offline nesta branch ocupa cerca de 2,02 MB antes da compressão HTTP. As três fotografias das barcas somam cerca de 607 kB e a página inicial ocupa cerca de 877 kB. O logótipo aparece embutido várias vezes no HTML. Vale medir uma primeira abertura com rede móvel e comparar fotografias otimizadas e uma única cópia do logótipo, mantendo as imagens disponíveis sem rede. Estes pesos vêm dos ficheiros compilados. O tempo de abertura em rede móvel ainda precisa de medição.

**A sincronização merece um ensaio com volume.** A app tenta atualizar a fila a cada 3,5 segundos enquanto está visível. «Todos os dias» lê encomendas ativas em páginas de 100. Com um telemóvel e dois postos em simultâneo, vale medir os pedidos, bytes e tempo até uma alteração aparecer nos outros dispositivos antes de decidir se compensa alterar a sincronização. [Leitura da fila](../../src/app.js)

## Próximos ensaios, por ordem

1. **Leitura à distância.** Na TV do posto, pedir a alguém para identificar cliente, hora e corte sem se aproximar. Em Barcas, fazer o mesmo com preço, tamanho e hora. Este ensaio distingue o tamanho de letra que funciona no PC daquele que funciona na loja.
2. **Hora com contexto.** Em «Todos os dias», a encomenda das 15h de hoje aparece junto à das 11h30 de amanhã. Atualmente os cartões mostram só a hora. Experimentar «Hoje, 15h» e «Amanhã, 11h30» apenas quando há vários dias na fila e verificar se a equipa escolhe o pedido certo à primeira.
3. **Arranque no telemóvel.** Medir a primeira abertura e a reabertura offline antes e depois de otimizar as imagens. Assim dá para saber se a melhoria chega a quem está a receber uma encomenda ao balcão.
