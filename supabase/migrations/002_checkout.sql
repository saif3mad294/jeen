create function checkout(p jsonb,commit_order boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare o orders; v record; line record; sub numeric:=0; ship numeric; off numeric:=0; d discount_codes; cfg jsonb; c uuid; items jsonb:='[]'; tok uuid; method text:=p->>'method'; addr jsonb:=p->'delivery'; begin
select data into cfg from website_settings where id='published';
if coalesce((cfg->>'maintenance')::boolean,false) then raise exception 'Store temporarily closed';end if;
if commit_order then
tok:=(p->>'token')::uuid;
if tok is null then raise exception 'Missing request token';end if;
perform pg_advisory_xact_lock(hashtextextended(tok::text,0));
select * into o from orders where token=tok;
if found then return jsonb_build_object('id',o.id,'total',o.total);end if;
end if;
if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') not between 1 and 50 then raise exception 'Check your bag';end if;
for line in select (x->>'id')::uuid id,sum((x->>'qty')::int) qty,min((x->>'qty')::int) minimum from jsonb_array_elements(p->'items') x group by 1 order by 1 loop
select pv.*,pr.name,coalesce(pr.sale_price,pr.price) price into v from product_variants pv join products pr on pr.id=pv.product_id where pv.id=line.id and pr.published for update of pv,pr;
if not found or line.minimum<1 or line.qty is null or line.qty>least(99,v.stock) then raise exception 'A selected size is unavailable';end if;
sub:=sub+v.price*line.qty;
items:=items||jsonb_build_object('id',v.id,'qty',line.qty,'price',v.price,'name',concat_ws(' / ',v.name,v.color,v.size));end loop;
select fee into strict ship from shipping_zones where id=(p->>'zone')::uuid;
if (cfg->>'free_shipping')::numeric>0 and sub>=(cfg->>'free_shipping')::numeric then ship:=0;end if;
if coalesce(trim(p->>'code'),'')<>'' then
select * into d from discount_codes where code=upper(trim(p->>'code')) for update;
if not found or d.expires_at<=now() or sub<d.minimum or (select count(*) from discount_redemptions where discount_id=d.id)>=d.usage_limit then raise exception 'Discount unavailable';end if;
if d.kind='shipping' then ship:=0;else off:=least(sub,round(case when d.kind='fixed' then d.value else sub*d.value/100 end,2));end if;end if;
if not commit_order then return jsonb_build_object('subtotal',sub,'shipping',ship,'discount',off,'total',sub-off+ship);end if;
if p?'expected_total' and (p->>'expected_total')::numeric is distinct from sub-off+ship then raise exception 'Total changed. Refresh the checkout quote';end if;
if coalesce(addr->>'phone','') !~ '^(0|\+20)1[0125][0-9]{8}$' or exists(select from unnest(array['name','city','area','street','building']) k where length(trim(coalesce(addr->>k,'')))<1) then raise exception 'Complete the Egyptian phone number and address';end if;
if method is null or method not in ('cod','instapay','vodafone') or (method='cod' and coalesce((cfg->>'cod')::boolean,false)=false) or (method<>'cod' and (coalesce(cfg->>method,'')='' or coalesce(trim(p->>'reference'),'')='')) then raise exception 'Check payment details';end if;
insert into customers(name,phone,email) values(addr->>'name',addr->>'phone',nullif(addr->>'email','')) returning id into c;
addr:=addr||jsonb_build_object('governorate',(select name from shipping_zones where id=(p->>'zone')::uuid));
insert into customer_addresses(customer_id,address) values(c,addr);
insert into orders(token,customer_id,delivery,subtotal,shipping,discount,total) values(tok,c,addr,sub,ship,off,sub+ship-off) returning * into o;
for line in select * from jsonb_to_recordset(items) as x(id uuid,qty int,price numeric,name text) loop
insert into order_items(order_id,variant_id,description,price,qty) values(o.id,line.id,line.name,line.price,line.qty);
update product_variants set stock=stock-line.qty where id=line.id;
insert into inventory_transactions(order_id,variant_id,delta) values(o.id,line.id,-line.qty);end loop;
insert into payments(order_id,method,reference,proof) values(o.id,method,p->>'reference',p->>'proof');
insert into order_status_history(order_id,status) values(o.id,o.status);
if d.id is not null then insert into discount_redemptions(discount_id,order_id) values(d.id,o.id);end if;
return jsonb_build_object('id',o.id,'total',o.total);end $$;
revoke all on function checkout(jsonb,boolean) from public,anon,authenticated;
grant execute on function checkout(jsonb,boolean) to service_role;
create function manage_order(oid uuid,new_status text,paid boolean,note text,shipment_info text) returns void language plpgsql security definer set search_path=public as $$
declare o orders; r record;begin
if not is_owner() then raise exception 'Forbidden';end if;
select * into strict o from orders where id=oid for update;
if o.status<>new_status and (o.status in ('Cancelled','Returned') or (new_status='Returned' and o.status<>'Delivered') or (o.status='Delivered' and new_status<>'Returned')) then raise exception 'Invalid status transition';end if;
if new_status in ('Cancelled','Returned') and o.status<>new_status then
for r in select * from order_items where order_id=oid order by variant_id loop
update product_variants set stock=stock+r.qty where id=r.variant_id;
insert into inventory_transactions(order_id,variant_id,delta) values(oid,r.variant_id,r.qty);end loop;end if;
update orders set status=new_status,notes=note,shipment=shipment_info where id=oid;
update payments set verified=paid where order_id=oid;
if o.status<>new_status then insert into order_status_history(order_id,status) values(oid,new_status);end if;
insert into admin_activity_logs(actor,action) values(auth.uid(),'Updated order '||oid);end $$;
revoke all on function manage_order(uuid,text,boolean,text,text) from public,anon;
grant execute on function manage_order(uuid,text,boolean,text,text) to authenticated;
