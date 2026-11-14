import { STORE } from '../config/store'

const p = STORE.payments

export interface FaqGroup {
  title: string
  items: { q: string; a: string }[]
}

export const FAQ: FaqGroup[] = [
  {
    title: 'Como comprar',
    items: [
      {
        q: 'Como funciona a compra pelo WhatsApp?',
        a: 'Você escolhe os produtos e coloca no carrinho, preenche seus dados de entrega e a forma de pagamento, e o site monta uma mensagem com o pedido completo. Ao tocar em "Enviar pedido pelo WhatsApp", a conversa abre com a gente e é só enviar. Nossa equipe confirma estoque, frete e prazo, e passa o link ou a chave para pagamento.',
      },
      {
        q: 'Preciso criar conta para comprar?',
        a: 'Não. O carrinho, os favoritos e seus pedidos ficam guardados no próprio navegador. Se você trocar de celular ou limpar os dados do navegador, essa lista recomeça.',
      },
      {
        q: 'O pedido só vale depois da confirmação?',
        a: 'Sim. O pedido enviado pelo site é uma solicitação. Ele é confirmado quando a nossa equipe responde no WhatsApp com estoque, valor do frete e prazo, e o pagamento é feito.',
      },
    ],
  },
  {
    title: 'Pagamento',
    items: [
      {
        q: 'Quais formas de pagamento vocês aceitam?',
        a: `Pix com ${p.pixDiscountPercent}% de desconto, cartão de crédito em até ${p.interestFreeInstallments}x sem juros (até ${p.maxInstallments}x com juros da operadora), cartão de débito e dinheiro na retirada. Para pagamentos a distância enviamos um link de pagamento seguro ou a chave Pix.`,
      },
      {
        q: 'Vocês emitem nota fiscal?',
        a: 'Sim, todas as vendas têm nota fiscal. Se quiser a nota no seu CPF, informe o número no checkout.',
      },
    ],
  },
  {
    title: 'Entrega e retirada',
    items: [
      {
        q: 'Vocês entregam na minha cidade?',
        a: 'Fazemos entrega local e enviamos para todo o Brasil por Correios ou transportadora. O valor e o prazo são calculados pelo seu CEP e informados no WhatsApp antes do pagamento.',
      },
      {
        q: 'Posso retirar na loja?',
        a: 'Pode, sem custo. Escolha "Retirar na loja" no checkout e avisamos pelo WhatsApp quando o pedido estiver separado.',
      },
    ],
  },
  {
    title: 'Produtos e compatibilidade',
    items: [
      {
        q: 'Como sei se a capinha serve no meu celular?',
        a: 'Escolha o seu aparelho no topo do site ou na página inicial. A partir daí, cada produto mostra se serve ou não no seu modelo, e nas capas e películas você seleciona o modelo exato antes de comprar.',
      },
      {
        q: 'Vocês instalam a película?',
        a: 'Sim. Comprando para retirar, instalamos a película na hora e sem custo.',
      },
    ],
  },
  {
    title: 'Trocas e garantia',
    items: [
      {
        q: 'Posso desistir da compra?',
        a: `Sim. Em compras feitas a distância você tem ${STORE.returnDays} dias a partir do recebimento para desistir, sem precisar explicar o motivo (art. 49 do Código de Defesa do Consumidor). Devolvemos o valor pago, inclusive o frete.`,
      },
      {
        q: 'Qual é a garantia dos produtos?',
        a: `Todos os produtos têm garantia legal de ${STORE.warrantyDays} dias contra defeito. Alguns têm garantia adicional do fabricante, informada na página do produto.`,
      },
    ],
  },
]
