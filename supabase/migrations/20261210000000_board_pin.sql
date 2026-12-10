-- Board-Schlüssel als kurze PIN erlauben (mind. 4 Zeichen) und auf 1947 festlegen
create or replace function admin_set_board_key(p_value text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
	if p_value is null or length(trim(p_value)) < 4 then
		raise exception 'Die PIN muss mindestens 4 Zeichen lang sein';
	end if;
	insert into app_secrets (key, value) values ('board_key', trim(p_value))
	on conflict (key) do update set value = excluded.value;
end;
$$;

revoke all on function admin_set_board_key(text) from public, anon;
grant execute on function admin_set_board_key(text) to authenticated;

insert into app_secrets (key, value) values ('board_key', '1947')
on conflict (key) do update set value = excluded.value;
