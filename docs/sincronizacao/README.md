# Sincronização com 100 encomendas

Em três ensaios, o pedido misto chegou uma vez a cada posto. O levantamento só ficou disponível depois de ambos os postos terminarem. As capturas mostram o pedido prioritário do Mar Azul no topo das filas.

[Telemóvel](telemovel.png) · [Peixe-Marisco](peixe.png) · [Barcas](barcas.png)

## Resultados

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

Com as dependências do projeto e o Chromium do Playwright instalados, executar `npm run test:sync`. Para usar o Chrome instalado no Windows e variar o momento do envio, executar em PowerShell na raiz do repositório.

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
