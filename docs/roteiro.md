# Roteiro da DDM-Encomendas

A prioridade é a equipa conseguir tirar um pedido ao balcão e prepará-lo com poucos toques. A proposta é experimentar uma mudança de cada vez na pré-visualização. Depois de a equipa a usar, escolhemos a próxima.

## Ponto de partida

A app já tem dois postos, folha manuscrita, questionário de Barcas, histórico por contacto e as ações **Pronta** e **Desfazer**. A gravação da folha na base partilhada depende da migração 005. O repositório inclui o SQL e a reversão. O estado da instalação na loja precisa de confirmação.

**Simular SMS** cria exemplos no navegador da pré-visualização. O cartão e as ações podem ser experimentados hoje. A receção de mensagens do telemóvel da loja e a ligação ao futuro site são entregas posteriores.

## Ordem proposta

1. **Experimentar o telemóvel no balcão.** Nesta revisão, testar em retrato no telemóvel que a equipa já usa. Tocar no **+**, apontar «4 robalos de 1 kg cada, amanhados» e «2 kg de gamba», guardar e encontrar o pedido na fila. A outra pessoa deve conseguir ler as duas linhas, tocar em **Pronta** e **Desfazer** sem ampliar a página.

2. **Afinar o cartão com as cores da Delícias do Mar.** Começar pelo Peixe-Marisco. Usar o azul-petróleo do símbolo nos títulos, o turquesa na seleção e o verde no **+**. Experimentar com quatro pedidos de teste. A equipa deve conseguir apontar o restaurante, a hora combinada e a ação seguinte em cada cartão, tanto ao balcão como no telemóvel.

3. **Ensaiar a folha na base partilhada.** Verificar o estado da 005 e ensaiar a versão que vai ser publicada numa base de testes. Guardar uma folha no telemóvel, repetir o envio e abri-la noutro dispositivo. Deve existir uma única encomenda, com o desenho completo no histórico. Qualquer aplicação da migração na loja fica para aprovação própria.

4. **Pôr os restaurantes habituais a um toque.** Quando a loja fornecer a lista, permitir fixar os restaurantes escolhidos pela equipa no topo da folha. Experimentar dois pedidos do mesmo restaurante em dias diferentes. O nome deve ser selecionável com um toque e o histórico deve reunir os dois pedidos na mesma ficha.

5. **Simplificar as preferências de Barcas.** Com a lista de mariscos da loja, apresentar as opções da casa em botões. Testar uma barca «à maneira da casa» e outra com «evitar mexilhão». A primeira deve avançar sem escrever nada. Na segunda, a restrição deve ficar legível no posto Barcas.

6. **Partilhar um pedido externo entre os postos.** Levar o circuito já simulado para uma base de testes. Fazer o mesmo pedido aparecer em duas sessões e tocar em **Aceitar** nas duas. Deve entrar uma única vez na preparação do posto certo. Experimentar também **Recusar** e confirmar que o pedido sai da fila.

7. **Receber o primeiro SMS real.** Começar com um remetente autorizado a enviar um SMS de teste para o Android da loja. Confirmar que o posto recebe o texto original, identifica o restaurante e permite à equipa decidir. Se o Android voltar a encaminhar o mesmo SMS após uma quebra de ligação, deve continuar a existir um só pedido. O envio de respostas pelo botão **Contactar** pode ser experimentado numa entrega seguinte.

8. **Ligar o futuro `ddm-website`.** Quando o site estiver pronto, enviar uma encomenda de teste pelo mesmo circuito de receção. A equipa deve poder aceitá-la em **Encomendas**, e o cliente do site deve ter acesso apenas ao seu pedido.

**Depois do ensaio no telemóvel, qual foi o toque mais dispensável ou o texto mais difícil de ler?** A resposta da equipa orienta o primeiro ajuste visual.
