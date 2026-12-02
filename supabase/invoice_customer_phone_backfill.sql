-- Jalankan di Supabase SQL Editor untuk mengisi nomor HP pada invoice service lama.
update public.sales as invoice
set customer_phone = ticket.customer_phone
from public.service_tickets as ticket
where invoice.service_ticket_id = ticket.id
  and nullif(btrim(invoice.customer_phone), '') is null
  and nullif(btrim(ticket.customer_phone), '') is not null;
