# Techcell – loja virtual com painel

Loja de celulares e acessórios em **React 19 + Vite 6 + TypeScript**, com banco de dados, login e painel administrativo no **Supabase**. O cliente monta o carrinho, o pedido é **registrado no banco** (reserva o estoque e ganha um número, ex. TC1004) e a conversa é aberta no **WhatsApp (32) 98513-7560** para a loja confirmar frete e pagamento.

## O que tem

| Parte | Funções |
| --- | --- |
| Loja (celular e computador) | Tela de entrada; home com banners que passam sozinhos (barra de tempo, pausa, arrastar), ofertas em carrossel automático, vitrines que andam sozinhas, faixa de condições; produto voando até o carrinho, favoritos com animação, seções que surgem ao rolar, transição entre páginas (tudo desliga com "reduzir movimento" do sistema); categorias, ideias e newsletter; busca com sugestões e tolerância a erro; filtros e ordenação; página de produto com galeria, zoom, variações (cor, armazenamento, modelo do aparelho), vídeo, frete por CEP, avaliações e "avise-me"; comparação; favoritos; vistos recentemente |
| Compra | Carrinho com cupom e frete calculados pelo banco; checkout em 4 etapas (dados, entrega e frete, pagamento, revisão com resumo do contrato); pedido registrado com número e reserva de estoque; mensagem pronta no WhatsApp; confirmação; acompanhamento sem conta (número + WhatsApp) |
| Área do cliente | Cadastro, login, recuperação de senha, pedidos com andamento e rastreio, cancelamento, troca/devolução/suporte, endereços, favoritos na conta, avaliações, dados pessoais, privacidade (baixar dados, pedir exclusão, ofertas) |
| Painel (`/admin`) | Visão geral com gráficos e alertas; pedidos (situação, pagamento, frete, rastreio, histórico, WhatsApp do cliente, impressão); produtos (cadastro completo, fotos, variações, compatibilidade); estoque com histórico; clientes; trocas e suporte; moderação de avaliações; avise-me, carrinhos abandonados e newsletter; cupons; página inicial (banners, ideias, categorias, aparelhos); relatórios CSV; configurações; equipe e registro de ações |

Perfis do painel: **Atendente** (pedidos, clientes, avaliações, solicitações), **Gerente** (+ produtos, estoque, cupons, página inicial, relatórios) e **Administrador** (tudo, inclusive configurações e equipe). As permissões são conferidas no banco (RLS), não só na tela.

## Rodar no computador

```bash
npm install
cp .env.example .env.local   # e cole a chave anon pública do projeto
npm run dev                  # http://localhost:5173
npm run build                # gera dist/ para publicar
```

Requer Node 18 ou mais novo.

## Publicar na Vercel

1. Suba esta pasta para um repositório no GitHub.
2. Na Vercel, importe o repositório (ela detecta o Vite).
3. Em **Settings → Environment Variables**, cadastre:
   - `VITE_SUPABASE_URL` = `https://vfitbkhitdbxziptlrvc.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = a chave **anon/publishable** do projeto (Supabase → Project Settings → API). Nunca use a `service_role`.
4. Depois do primeiro deploy, no Supabase em **Authentication → URL Configuration**, coloque o endereço do site em *Site URL* e adicione `https://SEU-SITE/conta` e `https://SEU-SITE/conta/nova-senha` em *Redirect URLs* (links de confirmação de e-mail e de nova senha).

O `vercel.json` já faz as rotas funcionarem ao recarregar (`/produto/...`, `/admin/...`).

## Primeiro acesso ao painel

1. Crie uma conta na loja em `/conta` com o e-mail do dono.
2. No Supabase, abra **SQL Editor** e rode:
   ```sql
   select value ->> 'code' as codigo from public.settings where key = 'admin_claim';
   ```
3. Na loja, entre em **Minha conta → Meus dados → "Sou o dono da loja e tenho um código de ativação"** e cole o código. Ele funciona uma única vez.
4. Abra `/admin`. Em **Configurações**, preencha razão social, CNPJ, endereço, e-mail e horários (o rodapé e o checkout exigem esses dados por lei). Em **Equipe**, dê acesso aos funcionários.

## Banco de dados

As migrações estão em `supabase/migrations` (já aplicadas no projeto `techcell`):

- `001_schema.sql` – tabelas (produtos, variações, estoque, pedidos, clientes, cupons, avaliações, conteúdo, auditoria)
- `002_security.sql` – regras de acesso por perfil (RLS) e armazenamento de imagens
- `003_functions.sql` – regras de negócio: catálogo, cálculo de cupom/Pix/frete, registro de pedido com reserva de estoque, painel, cancelamento automático de pedidos sem confirmação
- `004_hardening.sql` – endurecimento de segurança
- `seed.sql` – catálogo de exemplo (27 produtos)

Os **preços e totais são sempre recalculados no banco**: o navegador não consegue alterar valor, cupom ou estoque de um pedido.

## O que ainda depende de você

| Item | Situação |
| --- | --- |
| Dados legais da empresa | Preencher em Painel → Configurações |
| Preços, estoques e fotos reais | Os 27 produtos são exemplo. Edite em Painel → Produtos |
| Pagamento online (Pix com QR Code, cartão) | Não integrado: o pagamento é combinado no WhatsApp, como pedido. Para cobrar no site, é preciso contratar um gateway (Mercado Pago, PagSeguro, Stripe) e criar a confirmação por webhook; o pedido já tem `payment_status` pronto para isso |
| Frete dos Correios/transportadora | Entrega local tem valor por cidade (Configurações). Outras cidades recebem o valor pelo WhatsApp. Cálculo automático exige contrato com Correios, Melhor Envio ou similar |
| E-mails automáticos | O Supabase envia confirmação de conta e nova senha. Avisos de pedido aparecem na conta do cliente e saem pelo WhatsApp; e-mail transacional exige um serviço como Resend |
| Google Analytics e Search Console | Cole os códigos em Configurações. O Analytics só carrega para quem aceitar no aviso de privacidade |

## Estrutura

```
public/            fotos (WebP), logo, ícones, robots.txt
src/
  admin/           painel: visão geral, pedidos, produtos, estoque, clientes, marketing, configurações
  components/      cabeçalho, rodapé, home, cards, galeria, frete, interface
  config/          dados iniciais da loja (os reais vêm do banco)
  context/         login, catálogo, carrinho, favoritos, comparação, avisos
  data/            catálogo de reserva (usado se o banco não responder)
  lib/             cliente do Supabase, roteador, busca, preços, WhatsApp, máscaras, SEO, estatísticas
  pages/           loja, carrinho, checkout, pedidos, conta, páginas institucionais
  styles/          CSS
supabase/          migrações e dados de exemplo
```

## Páginas

Loja: `/` · `/loja` · `/categoria/:slug` · `/ofertas` · `/produto/:slug` · `/carrinho` · `/checkout` · `/pedido/:numero` · `/acompanhar` · `/favoritos` · `/comparar`
Conta: `/conta` · `/conta/pedidos` · `/conta/enderecos` · `/conta/favoritos` · `/conta/avaliacoes` · `/conta/solicitacoes` · `/conta/dados` · `/conta/privacidade`
Institucional: `/sobre` · `/contato` · `/duvidas` · `/trocas-e-devolucoes` · `/entregas-e-pagamentos` · `/politica-de-privacidade` · `/termos-de-uso`
Painel: `/admin` e seções
