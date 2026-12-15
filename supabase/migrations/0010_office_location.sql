-- Lokasi kantor: kota dan link Google Maps. Diisi admin lewat Master Kantor.
alter table closing.offices add column if not exists kota text;
alter table closing.offices add column if not exists maps_url text;
