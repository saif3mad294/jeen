create function stamp_update() returns trigger language plpgsql as $$ begin new.updated_at=now();return new;end $$;
do $$ declare t text;begin
for t in select tablename from pg_tables where schemaname='public' and tablename=any(array['profiles','user_roles','categories','collections','collection_products','products','product_images','product_variants','website_settings','homepage_sections','navigation_links','content_pages','shipping_zones','discount_codes','customers','customer_addresses','orders','order_items','payments','discount_redemptions','order_status_history','inventory_transactions','admin_activity_logs','newsletter_subscribers']) loop
execute format('alter table %I add column if not exists created_at timestamptz not null default now(), add column updated_at timestamptz not null default now()',t);
execute format('create trigger stamp before update on %I for each row execute function stamp_update()',t);
end loop;end $$;
grant select,insert,update,delete on newsletter_subscribers to service_role;
grant select on orders,payments to service_role;
create function audit_edit() returns trigger language plpgsql security definer set search_path=public as $$begin
if auth.uid() is not null then insert into admin_activity_logs(actor,action) values(auth.uid(),concat(tg_op,' ',tg_table_name,' ',coalesce(new.id::text,old.id::text)));end if;
return null;end $$;
do $$ declare t text;begin foreach t in array array['products','product_images','product_variants','website_settings','homepage_sections','navigation_links','content_pages','shipping_zones','discount_codes','collections','categories','collection_products'] loop execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_edit()',t);end loop;end $$;
create function product_popularity() returns table(product_id uuid,qty bigint) language sql stable security definer set search_path=public as $$
 select v.product_id,sum(i.qty)::bigint from order_items i join product_variants v on v.id=i.variant_id join products p on p.id=v.product_id join orders o on o.id=i.order_id where p.published and o.status in ('Confirmed','Processing','Shipped','Delivered') group by v.product_id
$$;
revoke all on function product_popularity() from public;grant execute on function product_popularity() to anon,authenticated;
insert into homepage_sections(name,position,visible) values('Featured',5,false),('New arrivals',6,false),('Best sellers',7,false),('Featured collections',8,false),('Brand story',9,false);
