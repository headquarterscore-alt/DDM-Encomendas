# Sincronização com 100 encomendas

Em três ensaios, o pedido misto chegou uma vez a cada posto. O levantamento só ficou disponível depois de ambos os postos terminarem. As capturas mostram o pedido prioritário do Mar Azul no topo das filas.

[Telemóvel](telemovel.png) · [Peixe-Marisco](peixe.png) · [Barcas](barcas.png)

## Ensaio com avisos em tempo real

Com as mesmas 100 encomendas e três sessões de Chrome, a mediana desde a confirmação no telemóvel até ao cartão ficou abaixo de meio segundo nos dois postos.

| Mediana de três ensaios | Consulta periódica | Aviso de alteração |
| --- | ---: | ---: |
| Novo pedido em Peixe-Marisco | 1,51 s | 0,45 s |
| Novo pedido em Barcas | 1,54 s | 0,45 s |
| Após reconexão em Peixe-Marisco | 2,80 s | 0,68 s |
| Após reconexão em Barcas | 2,82 s | 0,68 s |

O teste acrescentou um canal simulado com 40 ms de atraso aos 80 ms de cada consulta. Os tempos de chegada a Peixe-Marisco e Barcas foram 467/463 ms, 450/445 ms e 448/444 ms. Com a fila parada, os três aparelhos juntos passaram de 18 leituras HTTP em dois ciclos de 3,5 s para zero na janela de 7 s observada. Os sinais de manutenção da ligação não entram nessa conta. Há uma verificação de segurança a cada 30 s. Estes valores não medem a rede da loja.

O ensaio também confirmou que cinco avisos durante a leitura da segunda página provocaram uma única releitura. Retirar a encomenda no telemóvel removeu o cartão dos dois postos. Quando o canal de Peixe-Marisco caiu, a app continuou a receber as alterações de Barcas pela consulta periódica. Após uma resposta perdida, o aviso de envio pendente continuou visível durante cerca de 7,3 s enquanto a app confirmava o envio sem duplicar o pedido.

### Funcionamento e ativação

A [migração 008](../../migrations/008_sincronizacao.sql) acrescenta apenas a tabela de sinalização à [publicação do Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes). O sinal contém uma chave fixa e uma revisão. Uma alteração às encomendas, aos artigos, às tarefas ou aos SMS atualiza essa revisão uma vez por transação. Só a equipa autenticada pode ler o sinal. O [cliente](../../src/tempo-real.js) volta a consultar a fila com as permissões e os filtros habituais.

1. Verificar que a publicação `supabase_realtime` existe e inclui atualizações. Aplicar a 008 depois da 007 e com autorização para a base partilhada.
2. No ensaio com duas sessões autenticadas, verificar a indicação «Tempo real» ao passar sobre «Ligado». Criar uma encomenda mista, terminar cada preparação e retirá-la da fila. Confirmar também a atualização depois de perder e recuperar a ligação.
3. Para desfazer a alteração na base, aplicar a [reversão da 008](../../migrations/rollback/008_sincronizacao.sql) e recarregar a app nos postos. A consulta de 3,5 s mantém a fila atualizada sem o canal. A reversão preserva as encomendas e os SMS.

O [teste SQL](../../tests/008_sincronizacao.sql) é para uma base local descartável. Valida permissões, escrita, caixote e reversão de uma transação. A demonstração em `/dois-postos` na pré-visualização usa armazenamento local do navegador e nunca comunica com a loja.

## Resultados de referência da PR #36

Primeiro, os três ecrãs abriram a fila com **40 pedidos de peixe ou marisco, 40 de barcas e 20 mistos**. Cada posto mostrou os 60 cartões esperados, tanto em «Hoje» como em «Todos os dias». O teste compara os identificadores de todos os cartões.

No telemóvel, o teste usou **+ → Usar catálogo** para confirmar o pedido 101. O posto Peixe-Marisco recebeu os quatro robalos de 1 kg em filetes. Barcas recebeu a barca média de 120 € para seis pessoas. O pedido veio na segunda página da consulta e cada fila passou a ter 61 cartões.

| Ensaio | Confirmação até Peixe-Marisco | Confirmação até Barcas | Após reconexão até Peixe-Marisco | Após reconexão até Barcas | Após reconexão até sair de «Por enviar» |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 2,88 s | 2,88 s | 2,53 s | 2,52 s | 7,26 s |
| 2 | 1,51 s | 1,54 s | 2,80 s | 2,82 s | 7,27 s |
| 3 | 0,43 s | 0,43 s | 2,88 s | 2,88 s | 7,31 s |

As três últimas colunas referem-se a outro pedido, criado **sem Internet** depois do levantamento do Mar Azul. O telemóvel reabriu sem ligação com um pedido por enviar. Quando recuperou a ligação, a loja simulada guardou o pedido e interrompeu a resposta. Os postos já o viam durante a espera. O telemóvel repetiu o envio com o mesmo identificador e a loja devolveu o registo existente. A fila terminou com 101 encomendas ativas e uma entregue.

Num quarto ensaio, Barcas ficou sem ligação depois de marcar a barca como pronta. Peixe-Marisco terminou os robalos entretanto. O levantamento apareceu no telemóvel e em Peixe-Marisco. Barcas recuperou o estado correto automaticamente ao voltar a ter rede.

## Custo da atualização

Com 100 encomendas ativas e «Todos os dias», cada ecrã voltou a ler 100 encomendas, uma página vazia para verificar se havia mais e a caixa de SMS vazia. No conjunto foram **9 consultas a cada 3,5 s**, mesmo com as filas paradas. Cada ecrã recebeu 76 569 bytes de JSON por ciclo, cerca de 2 874 bytes se comprimidos com gzip. A amostra usa dados repetidos de catálogo, sem desenhos. O tamanho real depende das encomendas e da compressão aplicada pelo servidor.

## Como repetir

O ensaio usou a versão da PR #35 em três sessões independentes do Chrome no mesmo PC. O telemóvel mede 390 × 844 e cada posto 1440 × 900. As sessões partilham uma API local com 80 ms de espera por resposta e sem limite de largura de banda. Cada tempo termina no primeiro fotograma com o cartão na fila. A rede da loja, o desempenho do Supabase e os equipamentos físicos ficam por medir.

Com as dependências do projeto e o Chromium do Playwright instalados, executar `npm run test:sync` com o canal simulado ou `npm run test:sync -- --sem-canal` para a referência periódica. Para usar o Chrome instalado no Windows e variar o momento do envio, executar em PowerShell na raiz do repositório.

```powershell
$env:DDM_BROWSER = 'chrome'
node build.mjs
foreach ($pausa in 0, 1200, 2400) {
    $env:DDM_PAUSE_MS = "$pausa"
    node tests/sincronizacao.cjs
    if ($LASTEXITCODE -ne 0) { break }
}
```

Para atualizar as três capturas, usar `node tests/sincronizacao.cjs --capturas` depois da compilação. O [teste](../../tests/sincronizacao.cjs) usa sessões fictícias, interceta as chamadas à [loja simulada](../../tests/loja-simulada.cjs) e dispensa credenciais da equipa.
