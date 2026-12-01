insert into product_variants(product_id,size,color,sku,stock)
select p.id, s.size, c.color, upper(p.slug || '-' || s.size), 0
from products p join (values ('hoodie-burgundy','Burgundy'), ('hoodie-black','Black'), ('hoodie-yellow','Yellow'), ('crewneck-burgundy','Burgundy'), ('crewneck-black','Black'), ('crewneck-graphite','Graphite'), ('crewneck-yellow','Yellow')) c(slug,color) on c.slug=p.slug
cross join (values ('M'),('XL'),('XXL')) s(size)
on conflict (product_id,size,color) do nothing;
