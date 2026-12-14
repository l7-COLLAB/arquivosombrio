create table public.miani_reader_sections (
 book_slug text references public.miani_digital_books(slug),
 section_no integer check (section_no between 1 and 34),
 heading text not null, paragraphs jsonb not null check (jsonb_array_length(paragraphs)>0),
 primary key(book_slug,section_no)
);
alter table public.miani_reader_sections enable row level security;
revoke all on public.miani_reader_sections from public,anon,authenticated;
drop policy if exists miani_pdf_buyer_select on storage.objects;
insert into public.miani_digital_books(slug,title,price_cents) values ('combo-helena-ward','Helena Ward · Livros I e II',5490);
update public.miani_digital_books set price_cents=case slug when 'os-dias-de-outubro' then 2589 else 3490 end
where slug in ('os-dias-de-outubro','fora-da-planta') and not on_sale;
create function public.miani_read_section(p_book text,p_section integer)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('heading',s.heading,'paragraphs',s.paragraphs)
 from public.miani_reader_sections s
 where s.book_slug=p_book and s.section_no=p_section
 and p_book in ('os-dias-de-outubro','fora-da-planta')
 and (public.is_arquivo_sombrio_admin() or exists (
 select 1 from public.miani_pix_orders o where o.buyer_id=auth.uid() and o.status='approved'
 and o.book_slug in (p_book,'combo-helena-ward')))
$$;
revoke all on function public.miani_read_section(text,integer) from public,anon;
grant execute on function public.miani_read_section(text,integer) to authenticated;
create or replace function public.miani_guard_digital_offer() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.on_sale and exists (
 select 1 from (values ('os-dias-de-outubro',33),('fora-da-planta',34)) as b(slug,n)
 where new.slug in (b.slug,'combo-helena-ward') and
 (select count(*) from public.miani_reader_sections s where s.book_slug=b.slug and section_no<=b.n)<>b.n
 ) then raise exception 'Edição incompleta'; end if;
 return new;
end $$;