alter table public.users
  add column if not exists stripe_customer_id varchar(255),
  add column if not exists stripe_subscription_id varchar(255),
  add column if not exists stripe_subscription_status varchar(50) not null default 'inactive';

create unique index if not exists users_stripe_customer_id_unique_idx
  on public.users (stripe_customer_id)
  where stripe_customer_id is not null;

create unique index if not exists users_stripe_subscription_id_unique_idx
  on public.users (stripe_subscription_id)
  where stripe_subscription_id is not null;
