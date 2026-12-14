create or replace function public.miani_read_section(p_book text,p_section integer)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('heading',s.heading,'paragraphs',s.paragraphs)
 from public.miani_reader_sections s
 where s.book_slug=p_book and s.section_no=p_section
 and p_book in ('os-dias-de-outubro','fora-da-planta')
 and auth.uid() is not null
 and auth.role()='authenticated'
 and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and exists (
   select 1 from public.miani_pix_orders o
   where o.buyer_id=auth.uid() and o.status='approved'
     and o.book_slug in (p_book,'combo-helena-ward')
 )
$$;
revoke all on function public.miani_read_section(text,integer) from public,anon;
grant execute on function public.miani_read_section(text,integer) to authenticated;
revoke all on public.miani_reader_sections from public,anon,authenticated;