import { Mail, LifeBuoy } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function HelpSupportPage() {
  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <span>Organization</span>
          <span>/</span>
          <span className='text-foreground font-semibold'>Help & Support</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <Search />
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='flex flex-1 items-center justify-center p-6'>
        <Card className='w-full max-w-lg border-border/60 shadow-sm'>
          <CardHeader className='text-center'>
            <div className='mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary'>
              <LifeBuoy className='size-6' />
            </div>
            <CardTitle className='text-xl'>Help & Technical Support</CardTitle>
            <CardDescription>
              Need assistance with QR codes, dynamic redirects, departments, or account access?
            </CardDescription>
          </CardHeader>
          <CardContent className='flex flex-col items-center gap-4 text-center'>
            <div className='w-full rounded-lg border border-border/60 bg-muted/30 p-4 text-sm'>
              <p className='text-xs text-muted-foreground mb-1'>Support Contact Email</p>
              <a
                href='mailto:yashpouranik1245@gmail.com'
                className='font-mono font-semibold text-primary hover:underline'
              >
                yashpouranik1245@gmail.com
              </a>
            </div>
            <Button asChild className='w-full gap-2'>
              <a href='mailto:yashpouranik1245@gmail.com?subject=Enterprise%20QR%20Portal%20Support'>
                <Mail className='size-4' />
                <span>Send Support Email</span>
              </a>
            </Button>
          </CardContent>
        </Card>
      </Main>
    </>
  )
}
