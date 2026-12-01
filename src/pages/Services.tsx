import { useParams } from 'react-router';
import {
  serviceCategories,
  getCategorySubcategories,
  type Subcategory,
  type CategoryIndex,
} from '../data/yamlLoader';
import { FileText } from 'lucide-react';
import { categoryIcon } from '../lib/categoryIcons';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import ServicesSection from '../components/home/ServicesSection';
import SEO from '../components/SEO';
import DirectoryCard from '../components/ui/DirectoryCard';
import { CivicPage, Notice, PageHeader } from '../components/ui/PageFrame';
import HealthFacilities from '../components/services/HealthFacilities';
import { useState, useEffect } from 'react';

const categorySeo: Record<
  string,
  { title: string; description: string; keywords: string }
> = {
  'health-services': {
    title: 'Ocampo Health Services',
    description:
      'LGU Ocampo health services in Ocampo, Camarines Sur: check-ups, vaccines, medicines, hospitals, and health programs.',
    keywords:
      'lgu ocampo health, LGU Ocampo health, Ocampo health, Camarines Sur',
  },
  education: {
    title: 'LGU Ocampo education',
    description:
      'LGU Ocampo education in Ocampo, Camarines Sur: daycare, preschool, scholarships, and education support from the LGU.',
    keywords:
      'lgu ocampo education, LGU Ocampo education, Ocampo education, Camarines Sur',
  },
};

const Services: React.FC = () => {
  const { category } = useParams();
  const [categoryIndex, setCategoryIndex] = useState<CategoryIndex>({
    layout: 'grid',
    pages: [],
  });
  const [loading, setLoading] = useState(false);
  const subcategories: Subcategory[] = categoryIndex.pages;

  const getCategory = () => {
    return serviceCategories.categories.find(c => c.slug === category);
  };

  const categoryData = getCategory();
  const Icon = categoryIcon(categoryData?.icon) ?? FileText;

  useEffect(() => {
    if (category && categoryData) {
      setLoading(true);
      getCategorySubcategories(category)
        .then(setCategoryIndex)
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [category, categoryData]);

  if (!category) {
    return (
      <>
        <SEO
          title="Services"
          description={`Guides for ${import.meta.env.VITE_GOVERNMENT_NAME || 'Ocampo'}. Local fees, schedules, and hotlines stay off these pages until they are verified.`}
          keywords="government services, public services, local government, civic services"
        />
        <ServicesSection
          asPage
          eyebrow="Service guides"
          title="Services"
          description={`Guides published for ${import.meta.env.VITE_GOVERNMENT_NAME || 'Ocampo'}. Local fees, schedules, and hotlines stay off these pages until they are verified.`}
        />
      </>
    );
  }
  if (!categoryData) {
    return (
      <CivicPage>
        <Breadcrumbs />
        <Notice tone="error" title="Category not found">
          The category you are looking for does not exist.
        </Notice>
      </CivicPage>
    );
  }

  const pageTitle =
    categorySeo[category]?.title || categoryData.category || category;
  const health = category === 'health-services';

  const guideCards = loading ? (
    <p className="text-sm text-gray-500">Loading services...</p>
  ) : (
    <>
      {categoryIndex.title ? (
        <h2 className="text-xl font-bold tracking-tight text-gray-950">
          {categoryIndex.title}
        </h2>
      ) : null}
      {categoryIndex.description ? (
        <p className="text-sm text-gray-600">{categoryIndex.description}</p>
      ) : null}
      <div
        className={
          health
            ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 [@media(min-width:720px)_and_(min-height:640px)]:grid-cols-1'
            : categoryIndex.layout === 'grid'
              ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
              : 'grid grid-cols-1 gap-4'
        }
      >
        {subcategories.map(subcategory => (
          <DirectoryCard
            key={subcategory.slug}
            to={`/services/${category}/${subcategory.slug}`}
            title={subcategory.name}
            description={subcategory.description}
            badge={health ? undefined : categoryData.category || category}
            icon={<Icon className={health ? 'size-4' : 'size-5'} />}
            footer="Read page"
            compact={health}
          />
        ))}
      </div>
    </>
  );

  return (
    <>
      <SEO
        title={pageTitle}
        description={
          categorySeo[category]?.description || categoryData.description
        }
        keywords={
          categorySeo[category]?.keywords ||
          `${categoryData.category}, government services, public services, local government`
        }
      />
      <CivicPage className={health ? 'gap-5 lg:pb-6' : undefined}>
        <Breadcrumbs />
        {health ? (
          <>
            <header>
              <h1 className="text-2xl tracking-tight text-gray-950 sm:text-3xl">
                {pageTitle}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-gray-600">
                {categoryData.description}
              </p>
            </header>
            <div className="grid grid-cols-1 items-start gap-4 [@media(min-width:720px)_and_(min-height:640px)]:grid-cols-[minmax(0,1fr)_20rem] [@media(min-width:720px)_and_(min-height:640px)]:gap-5">
              <HealthFacilities />
              <nav
                aria-label="Health guides"
                className="min-w-0 [@media(min-width:720px)_and_(min-height:640px)]:sticky [@media(min-width:720px)_and_(min-height:640px)]:top-24"
              >
                {guideCards}
              </nav>
            </div>
          </>
        ) : (
          <>
            <PageHeader
              eyebrow="Service guide"
              title={pageTitle}
              description={categoryData.description}
            />
            {guideCards}
          </>
        )}
      </CivicPage>
    </>
  );
};

export default Services;
