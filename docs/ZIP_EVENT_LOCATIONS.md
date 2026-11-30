# ZIP locations for events

Organizers can look up a street address, find a ZIP area, or place a pin manually. ZIP lookup uses the bundled data through the same-origin `/api/locations/zip` route. No provider receives a ZIP lookup request. The map opens after a successful lookup or on request, and pin edits reuse that map.

A ZIP event displays the ZIP and available city/state. It retains its approximate label even if the organizer moves the pin. View-only and external-organizer rules continue to apply.

## Data and attribution

The bundled data comes from the [GeoNames US postal-code export](https://download.geonames.org/export/zip/US.zip), snapshot downloaded November 30, 2026. GeoNames publishes these postal-code files under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). See the [source and format notes](https://download.geonames.org/export/zip/). The organizer form credits GeoNames.

`src/data/us-zip-locations.json` retains 41,488 five-digit US ZIP keys with place names, state codes and WGS84 latitude/longitude. To reproduce it, read the tab-separated `US.txt` from the export archive. Retain US records with five-digit postal codes and valid coordinates, excluding military state codes AA, AE and AP and missing or zero/zero coordinates. For duplicate codes keep the highest accuracy rating, using the first source record on ties. Sort by ZIP and retain fields 3, 5, 10 and 11, counted from one. The source ZIP archive SHA-256 is `eed15db228d5765a4ebdeecc09f6bec18dad13ba15d7564bd2aab92329368699`.

These are representative or estimated points, and some follow a place center rather than a measured ZIP boundary centroid. ZIPs can span multiple towns. The chosen city/state is the dataset's representative label. Missing codes can still be valid mailing ZIP codes. Use manual pin selection for unsupported codes or an event that needs a specific meeting point.

## Test locally

1. Configure the app to use a disposable or local Supabase database. Apply migrations through `202611300010_event_zip_locations.sql` in order. If the database already has 001–009, apply only 010. The migration adds a nullable ZIP field and a new save function that uses the existing authorization and registration checks. Existing rows keep their address and pin behavior. A legacy client that replaces the address clears the old ZIP association.
2. Run `npm run dev` and sign in as an organizer. On `/organizer`, select **ZIP code only**, enter `01001`, select **Find ZIP area**, move the pin, and submit without entering a venue or street. Approve using an admin and check that the Explore preview and event page show the ZIP area and its approximate label.
3. Try `1001` and `00000` to check the format and unsupported-code messages. Switch to **Find a street address** and **Place a pin manually** to verify those flows. Repeat ZIP creation as an admin creating an external view-only listing.
4. In the browser Network panel, confirm that ZIP lookup calls only CommunityHub. Normal GL JS map traffic starts when a map is shown. Only the explicit street-address lookup contacts the Census Geocoder.

## Read-only release checks

Run this in the target project's Supabase SQL Editor before applying 010. If the ZIP column, view column, and save function are already present, compare the live definitions with 010 before deciding whether anything is pending. A partially present result calls for investigation rather than rerunning the file.

```sql
select
  exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'events'
      and column_name = 'location_zip') as event_zip_column,
  exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'event_list'
      and column_name = 'location_zip') as public_view_zip_column,
  to_regprocedure('public.save_event_with_location(uuid,text,text,text,timestamptz,timestamptz,text,text,text,double precision,double precision,integer,text,text,text,text,text,text,boolean)')
    as zip_save_function,
  exists (select 1 from pg_trigger
    where tgrelid = 'public.events'::regclass and tgname = 'clear_zip_on_address_change'
      and not tgisinternal and tgenabled <> 'D') as legacy_address_guard;
```

If the project tracks migrations, check history separately. A SQL Editor run may leave the history entry absent even when all four schema checks pass:

```sql
select to_regclass('supabase_migrations.schema_migrations') as history_table;
-- Run only if history_table is present.
select version from supabase_migrations.schema_migrations
where version in ('202611300008', '202611300009', '202611300010')
order by version;
```
